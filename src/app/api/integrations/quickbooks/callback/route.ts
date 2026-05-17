import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const realmId = url.searchParams.get("realmId");

    if (!code || !realmId) {
      return NextResponse.json({ error: "Missing code or realmId" }, { status: 400 });
    }

    const redirectUri = (process.env.QB_REDIRECT_URI || "").trim();

    const tokenRes = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${process.env.QB_CLIENT_ID}:${process.env.QB_CLIENT_SECRET}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      return NextResponse.json({ error: "Token exchange failed", status: tokenRes.status, details: err }, { status: 500 });
    }

    const tokens = await tokenRes.json();

    if (!tokens.access_token || !tokens.refresh_token) {
      return NextResponse.json({ error: "Missing tokens in response", keys: Object.keys(tokens) }, { status: 500 });
    }

    // Save to DB. Multi-connection rules:
    //  - If a row already exists for this realmId, refresh its tokens (don't
    //    change isPrimary/readOnly/label — those are user-managed).
    //  - If brand-new realmId AND no existing rows: this becomes primary.
    //  - If brand-new realmId AND existing rows present: starts in read-only,
    //    inactive-as-primary mode. The user explicitly flips it to primary
    //    from the settings page once they're ready to start writing here.
    const { prisma } = await import("@/lib/prisma");

    const tokenData = {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessTokenExpiresAt: new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
      refreshTokenExpiresAt: new Date(Date.now() + (tokens.x_refresh_token_expires_in || 8640000) * 1000),
    };

    const existing = await prisma.quickBooksAuth.findFirst({ where: { realmId } });

    if (existing) {
      // Re-authorizing the same realm — just refresh tokens; preserve flags.
      await prisma.quickBooksAuth.update({
        where: { id: existing.id },
        data: tokenData,
      });
    } else {
      const otherCount = await prisma.quickBooksAuth.count();
      const isFirstEver = otherCount === 0;
      await prisma.quickBooksAuth.create({
        data: {
          realmId,
          ...tokenData,
          isPrimary: isFirstEver, // first connection: write here. Otherwise: user opts-in.
          readOnly: !isFirstEver, // defensive default — admin must flip in /settings
          active: true,
          label: isFirstEver ? "Primary" : null,
        },
      });
    }

    const baseUrl = process.env.AUTH_URL || request.url;
    return NextResponse.redirect(new URL("/settings?qb=connected", baseUrl));
  } catch (err) {
    return NextResponse.json({ error: "QB callback failed", message: String(err) }, { status: 500 });
  }
}
