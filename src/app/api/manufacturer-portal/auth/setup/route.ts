export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { hashPassword } from "@/lib/manufacturer-auth";

interface SetupBody {
  token?: string;
  password?: string;
  name?: string;
}

const MIN_PASSWORD_LENGTH = 8;

/**
 * POST /api/manufacturer-portal/auth/setup
 * Accept an invite: validate the invite token, set password, activate account.
 */
export async function POST(request: NextRequest) {
  const body = await parseBody<SetupBody>(request);
  if (!body) return errorResponse("Invalid request body");

  const { token, password, name } = body;
  if (!token) return errorResponse("Invite token is required");
  if (!password) return errorResponse("Password is required");
  if (password.length < MIN_PASSWORD_LENGTH) {
    return errorResponse(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
    );
  }

  // Find the user with this invite token
  const user = await prisma.manufacturerUser.findUnique({
    where: { inviteToken: token },
  });

  if (!user) {
    return errorResponse("Invalid or expired invite token", 400);
  }

  if (user.activated) {
    return errorResponse("This invite has already been used", 400);
  }

  if (user.inviteExpiresAt && new Date() > user.inviteExpiresAt) {
    return errorResponse("This invite has expired", 400);
  }

  // Hash the password and activate the account
  const passwordHash = await hashPassword(password);

  await prisma.manufacturerUser.update({
    where: { id: user.id },
    data: {
      passwordHash,
      name: name?.trim() || user.name,
      activated: true,
      inviteToken: null, // Clear the token so it can't be reused
    },
  });

  return jsonResponse({ success: true });
}
