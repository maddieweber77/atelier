export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { clearManufacturerCookie } from "@/lib/manufacturer-auth";

/**
 * POST /api/manufacturer-portal/auth/logout
 * Clears the manufacturer auth cookie.
 */
export async function POST() {
  const response = NextResponse.json({ success: true });
  return clearManufacturerCookie(response);
}
