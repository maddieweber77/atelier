export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { auth } from "@/lib/auth";
import { randomBytes } from "crypto";

type Params = { params: Promise<{ id: string }> };

interface InviteBody {
  email?: string;
  name?: string;
}

const INVITE_EXPIRY_DAYS = 7;

/**
 * POST /api/manufacturers/[id]/invite
 * Admin action: create a manufacturer portal user with an invite token.
 * Returns the invite URL for the admin to share with the manufacturer.
 * Requires admin authentication (Google OAuth session).
 */
export async function POST(request: NextRequest, { params }: Params) {
  // Require admin auth — only logged-in admins can create invites
  const session = await auth();
  if (!session) return errorResponse("Unauthorized", 401);

  const { id: manufacturerId } = await params;

  const body = await parseBody<InviteBody>(request);
  if (!body) return errorResponse("Invalid request body");

  const { email, name } = body;
  if (!email) return errorResponse("Email is required");

  const trimmedEmail = email.trim().toLowerCase();

  // Verify manufacturer exists
  const manufacturer = await prisma.manufacturer.findUnique({
    where: { id: manufacturerId },
  });
  if (!manufacturer) return errorResponse("Manufacturer not found", 404);

  // Check if email is already in use by an active manufacturer user
  const existing = await prisma.manufacturerUser.findUnique({
    where: { email: trimmedEmail },
  });
  if (existing && existing.active) {
    return errorResponse("A portal user with this email already exists", 400);
  }

  // Generate invite token and expiry
  const inviteToken = randomBytes(32).toString("hex");
  const inviteExpiresAt = new Date();
  inviteExpiresAt.setDate(inviteExpiresAt.getDate() + INVITE_EXPIRY_DAYS);

  // Create or reactivate the manufacturer user
  if (existing && !existing.active) {
    // Reactivate a previously deactivated user with a new invite
    await prisma.manufacturerUser.update({
      where: { id: existing.id },
      data: {
        manufacturerId,
        name: name?.trim() || existing.name,
        inviteToken,
        inviteExpiresAt,
        activated: false,
        active: true,
      },
    });
  } else {
    await prisma.manufacturerUser.create({
      data: {
        manufacturerId,
        email: trimmedEmail,
        passwordHash: "", // Placeholder until setup
        name: name?.trim() || null,
        inviteToken,
        inviteExpiresAt,
      },
    });
  }

  // Build the invite URL
  const baseUrl = process.env.AUTH_URL || "http://localhost:3000";
  const inviteUrl = `${baseUrl}/manufacturer-portal/setup/${inviteToken}`;

  return jsonResponse(
    {
      inviteUrl,
      email: trimmedEmail,
      expiresAt: inviteExpiresAt.toISOString(),
    },
    201
  );
}
