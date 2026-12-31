// JSON API error helpers shared by API routes and client hooks.
// Runs in the browser too: do not import anything server-only here.
import type { ApiError } from "@/types";

/** Builds the JSON error response of an API route; `code` is snake_case. */
export function apiError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

export function isApiError(value: unknown): value is ApiError {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = value.error;
  return typeof error === "object" && error !== null && typeof (error as { code?: unknown }).code === "string";
}

/** Reads a request or response body as JSON; null when it is empty or not valid JSON. */
export async function readJson(message: Request | Response): Promise<unknown> {
  try {
    return await message.json();
  } catch (_error) {
    return null;
  }
}
