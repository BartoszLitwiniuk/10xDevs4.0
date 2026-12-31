import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { apiError } from "@/lib/api-error";
import { deletePlan } from "@/lib/services/plans";
import { createClient } from "@/lib/supabase";

export const prerender = false;

const IdSchema = z.uuid();

export const DELETE: APIRoute = async (context) => {
  const parsed = IdSchema.safeParse(context.params.id);
  if (!parsed.success) {
    return apiError(400, "validation_error", "Nieprawidłowy identyfikator planu.");
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return apiError(503, "service_unavailable", "Usługa jest chwilowo niedostępna. Spróbuj później.");
  }

  let deleted: boolean;
  try {
    deleted = await deletePlan(supabase, parsed.data);
  } catch (error) {
    console.error("plan delete failed", error instanceof Error ? error.message : error);
    return apiError(500, "delete_failed", "Nie udało się usunąć planu. Spróbuj ponownie.");
  }
  // RLS hides other users' plans, so "not owned" and "does not exist" look the same.
  if (!deleted) {
    return apiError(404, "plan_not_found", "Nie znaleziono planu.");
  }

  return new Response(null, { status: 204 });
};
