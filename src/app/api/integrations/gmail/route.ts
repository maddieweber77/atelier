export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";
import { syncRecentEmails } from "@/lib/gmail";

/**
 * GET /api/integrations/gmail — initiate Gmail OAuth flow
 */
export async function GET() {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const redirectUri = process.env.GMAIL_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    return errorResponse("Gmail credentials not configured", 500);
  }

  const scopes = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send",
  ].join(" ");

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
    `client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code&scope=${encodeURIComponent(scopes)}&access_type=offline&prompt=consent`;

  return jsonResponse({ authUrl });
}

/**
 * POST /api/integrations/gmail — manually trigger email sync
 */
export async function POST() {
  const results = await syncRecentEmails();
  return jsonResponse(results);
}
