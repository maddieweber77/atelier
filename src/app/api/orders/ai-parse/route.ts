export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { jsonResponse, errorResponse, parseBody } from "@/lib/api-helpers";
import { parseOrderWithAI } from "@/lib/ai-parse";

/**
 * POST /api/orders/ai-parse — parse image/text into a draft order
 */
export async function POST(request: NextRequest) {
  const body = await parseBody<{
    type: "text" | "image";
    content: string;
  }>(request);

  if (!body) return errorResponse("Invalid request body");
  if (!body.type || !body.content) return errorResponse("type and content are required");
  if (!["text", "image"].includes(body.type)) return errorResponse("type must be 'text' or 'image'");

  if (body.type === "text" && body.content.trim().length === 0) {
    return errorResponse("Content cannot be empty");
  }

  // Size guard for images
  if (body.type === "image" && body.content.length > 10 * 1024 * 1024) {
    return errorResponse("Image too large (max 10MB)");
  }

  try {
    const result = await parseOrderWithAI(body);
    return jsonResponse(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI parsing failed";
    return errorResponse(message, 500);
  }
}
