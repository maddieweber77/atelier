/**
 * Gmail API helpers for email sync.
 *
 * Architecture: Push via Google Cloud Pub/Sub (preferred) or polling fallback.
 * - watch() registers for push notifications on inbox changes
 * - history.list fetches new messages since last sync
 * - Messages are matched to clients by email address
 */

import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { logActivity } from "@/lib/order-helpers";

interface GmailTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

/**
 * Get a valid Gmail access token from the user's Google OAuth session.
 * Since we request Gmail scopes during Google sign-in, the access token
 * from NextAuth already has Gmail permissions.
 */
export async function getGmailAccessToken(): Promise<string> {
  // In API routes, get the token from the auth session
  const { auth } = await import("@/lib/auth");
  const session = await auth();
  const token = (session as unknown as Record<string, unknown> | null)?.accessToken as string;
  if (!token) throw new Error("Not authenticated. Sign in with Google first.");
  return token;
}

/**
 * Fetch recent messages from Gmail and match to clients.
 */
export async function syncRecentEmails(sinceMinutes = 15): Promise<{
  processed: number;
  matched: number;
  logged: number;
}> {
  const results = { processed: 0, matched: 0, logged: 0 };

  try {
    const token = await getGmailAccessToken();
    const after = Math.floor((Date.now() - sinceMinutes * 60 * 1000) / 1000);

    // Search for recent messages
    const searchRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=after:${after}&maxResults=50`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!searchRes.ok) {
      throw new Error(`Gmail API ${searchRes.status}: ${await searchRes.text()}`);
    }

    const searchData = await searchRes.json();
    const messages = searchData.messages || [];

    // Get all client emails for matching
    const clients = await prisma.client.findMany({
      where: { active: true, contactEmail: { not: null } },
      select: { id: true, name: true, contactEmail: true },
    });

    const emailToClient = new Map<string, { id: string; name: string }>();
    for (const c of clients) {
      if (c.contactEmail) {
        emailToClient.set(c.contactEmail.toLowerCase(), { id: c.id, name: c.name });
      }
    }

    for (const msg of messages) {
      results.processed++;

      // Fetch message metadata
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!msgRes.ok) continue;

      const msgData = await msgRes.json();
      const headers = msgData.payload?.headers || [];

      const from = headers.find((h: { name: string }) => h.name === "From")?.value || "";
      const to = headers.find((h: { name: string }) => h.name === "To")?.value || "";
      const subject = headers.find((h: { name: string }) => h.name === "Subject")?.value || "";
      const snippet = msgData.snippet?.slice(0, 100) || "";

      // Extract email addresses
      const fromEmail = extractEmail(from)?.toLowerCase();
      const toEmail = extractEmail(to)?.toLowerCase();

      // Determine direction and match to client
      let clientMatch: { id: string; name: string } | null = null;
      let direction: "sent" | "received" = "received";

      if (fromEmail && emailToClient.has(fromEmail)) {
        clientMatch = emailToClient.get(fromEmail)!;
        direction = "received";
      } else if (toEmail && emailToClient.has(toEmail)) {
        clientMatch = emailToClient.get(toEmail)!;
        direction = "sent";
      }

      if (!clientMatch) continue;
      results.matched++;

      // Check for duplicate (same gmail message ID)
      const existing = await prisma.activityLog.findFirst({
        where: {
          clientId: clientMatch.id,
          eventType: "EMAIL_LOGGED",
          metadata: { path: ["gmail_message_id"], equals: msg.id },
        },
      });

      if (existing) continue;

      // Find the client's most recent active order
      const activeOrder = await prisma.order.findFirst({
        where: { clientId: clientMatch.id, active: true },
        orderBy: { createdAt: "desc" },
      });

      await logActivity({
        orderId: activeOrder?.id,
        clientId: clientMatch.id,
        eventType: "EMAIL_LOGGED",
        user: "gmail-sync",
        action: `Email ${direction}: "${subject}"`,
        metadata: {
          direction,
          subject,
          gmail_message_id: msg.id,
          snippet,
          from: fromEmail,
          to: toEmail,
        },
      });

      results.logged++;

      // If client has an order waiting on their response and we received an email
      if (direction === "received" && activeOrder?.clientActionRequired) {
        // Don't auto-clear — just log that we got an email so the user can decide
        await logActivity({
          orderId: activeOrder.id,
          clientId: clientMatch.id,
          eventType: "SYSTEM",
          user: "gmail-sync",
          action: `Received email from ${clientMatch.name} while waiting on client response — review if this resolves the pending "${activeOrder.clientActionType?.replace(/_/g, " ").toLowerCase()}"`,
        });
      }
    }
  } catch (err) {
    console.error("Gmail sync error:", err);
  }

  return results;
}

function extractEmail(headerValue: string): string | null {
  const match = headerValue.match(/<([^>]+)>/) || headerValue.match(/([^\s<>]+@[^\s<>]+)/);
  return match ? match[1] : null;
}
