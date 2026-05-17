export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import {
  verifyPassword,
  createManufacturerToken,
  setManufacturerCookie,
} from "@/lib/manufacturer-auth";

interface LoginBody {
  email?: string;
  password?: string;
}

/**
 * POST /api/manufacturer-portal/auth/login
 * Authenticate a manufacturer user with email + password.
 * Sets an HttpOnly JWT cookie on success.
 */
export async function POST(request: NextRequest) {
  const body = await parseBody<LoginBody>(request);
  if (!body) return errorResponse("Invalid request body");

  const { email, password } = body;
  if (!email) return errorResponse("Email is required");
  if (!password) return errorResponse("Password is required");

  // Look up the manufacturer user — generic error to avoid leaking whether email exists
  const user = await prisma.manufacturerUser.findUnique({
    where: { email: email.trim().toLowerCase() },
    include: { manufacturer: { select: { id: true, name: true } } },
  });

  if (!user || !user.active || !user.activated) {
    return errorResponse("Invalid email or password", 401);
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  if (!passwordValid) {
    return errorResponse("Invalid email or password", 401);
  }

  // Create JWT and set cookie
  const token = await createManufacturerToken(user.id, user.manufacturerId);

  // Update last login timestamp
  await prisma.manufacturerUser.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const response = NextResponse.json({
    id: user.id,
    name: user.name,
    manufacturer: {
      id: user.manufacturer.id,
      name: user.manufacturer.name,
    },
  });

  return setManufacturerCookie(response, token);
}
