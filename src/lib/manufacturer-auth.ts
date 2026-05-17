import { SignJWT, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, scrypt, timingSafeEqual } from "crypto";

const COOKIE_NAME = "mfg-token";
const TOKEN_EXPIRY = "24h";

/**
 * Get the signing secret as a Uint8Array (required by jose).
 * Reuses AUTH_SECRET which is already a strong random string.
 */
function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(secret);
}

// ─── Password Hashing ───────────────────────────────────

/**
 * Hash a password using scrypt with a random 32-byte salt.
 * Returns a string in the format "salt:hash" (both hex-encoded).
 */
export async function hashPassword(password: string): Promise<string> {
  if (!password || password.length === 0) {
    throw new Error("Password cannot be empty");
  }

  const salt = randomBytes(32).toString("hex");

  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

/**
 * Verify a password against a stored hash.
 * Uses timing-safe comparison to prevent timing attacks.
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!password || !storedHash) return false;

  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash) return false;

  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else {
        try {
          const hashBuffer = Buffer.from(hash, "hex");
          resolve(timingSafeEqual(hashBuffer, derivedKey));
        } catch {
          resolve(false);
        }
      }
    });
  });
}

// ─── JWT Tokens ─────────────────────────────────────────

export interface ManufacturerTokenPayload {
  userId: string;
  manufacturerId: string;
}

/**
 * Create a signed JWT for a manufacturer user.
 * Embeds userId and manufacturerId in the token payload.
 */
export async function createManufacturerToken(
  userId: string,
  manufacturerId: string
): Promise<string> {
  return new SignJWT({ userId, manufacturerId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRY)
    .setSubject(userId)
    .sign(getSecret());
}

/**
 * Verify and decode a manufacturer JWT.
 * Returns the payload if valid, null if expired/invalid/tampered.
 */
export async function verifyManufacturerToken(
  token: string
): Promise<ManufacturerTokenPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());

    const userId = payload.userId as string | undefined;
    const manufacturerId = payload.manufacturerId as string | undefined;

    if (!userId || !manufacturerId) return null;

    return { userId, manufacturerId };
  } catch {
    // Expired, tampered, or invalid token
    return null;
  }
}

// ─── Request / Response Helpers ─────────────────────────

/**
 * Extract and verify the manufacturer token from a request's cookies.
 * Returns the decoded payload or null if not authenticated.
 */
export async function getManufacturerFromRequest(
  request: NextRequest
): Promise<ManufacturerTokenPayload | null> {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyManufacturerToken(token);
}

/**
 * Set the manufacturer auth cookie on a response.
 * HttpOnly + SameSite=Strict for security.
 * Secure flag is set in production only.
 */
export function setManufacturerCookie(
  response: NextResponse,
  token: string
): NextResponse {
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24, // 24 hours, matches TOKEN_EXPIRY
  });
  return response;
}

/**
 * Clear the manufacturer auth cookie.
 */
export function clearManufacturerCookie(response: NextResponse): NextResponse {
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}

/**
 * The cookie name used for manufacturer auth.
 * Exported for middleware to check.
 */
export const MANUFACTURER_COOKIE_NAME = COOKIE_NAME;
