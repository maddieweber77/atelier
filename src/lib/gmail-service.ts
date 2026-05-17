/**
 * Service-account-style Gmail sending for cron-driven email reminders.
 *
 * Sits alongside src/lib/gmail.ts which uses the active user's session token.
 * This module uses the persisted refresh token in `gmail_service_auth`
 * (captured the last time admin@atelier.example signed in).
 *
 * Returns null when no service token is configured yet — callers should
 * fall back to user-session sending OR no-op cleanly.
 */

import { prisma } from "@/lib/prisma";

const SERVICE_EMAIL = "admin@atelier.example";

/**
 * Get a valid access token for the service email, refreshing if needed.
 * Returns null if no token has been persisted yet.
 */
export async function getServiceAccessToken(): Promise<string | null> {
  const auth = await prisma.gmailServiceAuth.findUnique({
    where: { email: SERVICE_EMAIL },
  });
  if (!auth) return null;

  const now = new Date();
  const buffer = 5 * 60 * 1000;
  if (now.getTime() + buffer < auth.accessTokenExpiresAt.getTime()) {
    return auth.accessToken;
  }

  // Refresh
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: "refresh_token",
      refresh_token: auth.refreshToken,
    }),
  });
  if (!res.ok) {
    return null;
  }
  const tokens = await res.json();
  await prisma.gmailServiceAuth.update({
    where: { id: auth.id },
    data: {
      accessToken: tokens.access_token,
      accessTokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
    },
  });
  return tokens.access_token;
}

/**
 * Send a plain-text email FROM admin@atelier.example via Gmail API.
 * Throws if no service token is configured.
 */
export async function sendServiceEmail(opts: {
  to: string;
  subject: string;
  body: string;
}): Promise<void> {
  const token = await getServiceAccessToken();
  if (!token) {
    throw new Error(
      "No Gmail service token. Have admin@atelier.example sign in once to enable cron emails.",
    );
  }

  const raw = buildRawEmail({
    from: SERVICE_EMAIL,
    to: opts.to,
    subject: opts.subject,
    body: opts.body,
  });

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail send failed (${res.status}): ${errText}`);
  }
}

/**
 * Construct the base64url-encoded MIME message Gmail expects. Pure function.
 * Exported for testability.
 */
export function buildRawEmail(opts: {
  from: string;
  to: string;
  subject: string;
  body: string;
}): string {
  const lines = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    `Subject: ${opts.subject}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    opts.body,
  ];
  const msg = lines.join("\r\n");
  return Buffer.from(msg, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
