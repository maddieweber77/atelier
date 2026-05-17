import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { getUserRole } from "@/lib/admin-auth";

/**
 * Auth config — Google OAuth with Gmail scopes.
 *
 * When the user signs in with Google, we request Gmail read + send permissions
 * so the same auth flow handles both login AND email sync authorization.
 *
 * Access tokens are stored in the session so we can use them for Gmail API calls.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          scope: [
            "openid",
            "email",
            "profile",
            "https://www.googleapis.com/auth/gmail.readonly",
            "https://www.googleapis.com/auth/gmail.send",
          ].join(" "),
          access_type: "offline",
          prompt: "consent",
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      // On initial sign-in, store the Google tokens
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;

        // If this is admin@atelier.example signing in, persist their
        // tokens to gmail_service_auth so the cron can send reminder
        // emails without an active user session. The cron only ever
        // sends FROM that inbox, so only that account's tokens matter.
        const email = (profile as { email?: string } | undefined)?.email;
        if (
          email === "admin@atelier.example" &&
          account.refresh_token &&
          account.access_token &&
          account.expires_at
        ) {
          try {
            const { prisma } = await import("@/lib/prisma");
            await prisma.gmailServiceAuth.upsert({
              where: { email },
              update: {
                accessToken: account.access_token,
                refreshToken: account.refresh_token,
                accessTokenExpiresAt: new Date(account.expires_at * 1000),
              },
              create: {
                email,
                accessToken: account.access_token,
                refreshToken: account.refresh_token,
                accessTokenExpiresAt: new Date(account.expires_at * 1000),
              },
            });
          } catch {
            // Don't block sign-in if persistence fails — the user-session
            // path for sending emails still works.
          }
        }
      }

      // If the access token hasn't expired yet, return as-is
      if (typeof token.expiresAt === "number" && Date.now() < token.expiresAt * 1000) {
        return token;
      }

      // Access token has expired — refresh it using the refresh token
      if (token.refreshToken) {
        try {
          const res = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: process.env.GOOGLE_CLIENT_ID!,
              client_secret: process.env.GOOGLE_CLIENT_SECRET!,
              grant_type: "refresh_token",
              refresh_token: token.refreshToken as string,
            }),
          });

          if (res.ok) {
            const refreshed = await res.json();
            token.accessToken = refreshed.access_token;
            token.expiresAt = Math.floor(Date.now() / 1000) + refreshed.expires_in;
            // Google sometimes returns a new refresh token
            if (refreshed.refresh_token) {
              token.refreshToken = refreshed.refresh_token;
            }
          }
        } catch {
          // Refresh failed — token stays expired, user will need to re-login
        }
      }

      return token;
    },
    async session({ session, token }) {
      // Make access token available in the session
      (session as unknown as Record<string, unknown>).accessToken = token.accessToken;
      // Attach the user's role ("admin" | "viewer" | null) based on their email.
      // Computed at session-read time so changes to env vars take effect on
      // the next session refresh without forcing every user to re-login.
      if (session.user) {
        session.user.role = getUserRole(session.user.email);
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});
