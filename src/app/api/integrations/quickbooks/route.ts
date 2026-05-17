export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { jsonResponse, errorResponse } from "@/lib/api-helpers";

/**
 * GET /api/integrations/quickbooks — initiate OAuth flow
 */
export async function GET() {
  const clientId = process.env.QB_CLIENT_ID;
  const redirectUri = process.env.QB_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    return errorResponse("QuickBooks credentials not configured", 500);
  }

  const scope = "com.intuit.quickbooks.accounting";
  const state = Math.random().toString(36).slice(2);

  const authUrl = `https://appcenter.intuit.com/connect/oauth2?` +
    `client_id=${clientId}&response_type=code&scope=${scope}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;

  return jsonResponse({ authUrl });
}
