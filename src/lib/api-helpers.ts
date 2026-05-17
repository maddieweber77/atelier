import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

/**
 * Standard API response wrapper
 */
export function jsonResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/**
 * Standard error response
 */
export function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Parse JSON body from request, return null if invalid
 */
export async function parseBody<T>(request: NextRequest): Promise<T | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * Convert a value to Prisma JSON input. Handles null → Prisma.JsonNull.
 */
export function toJsonInput(
  value: unknown
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === null || value === undefined) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

/**
 * Get search params as an object
 */
export function getSearchParams(request: NextRequest): Record<string, string> {
  const params: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    params[key] = value;
  });
  return params;
}
