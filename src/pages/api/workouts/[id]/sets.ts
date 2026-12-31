import type { APIRoute } from "astro";
import { readJson } from "@/lib/api-error";
import { createSet } from "@/lib/services/workouts";
import { createClient } from "@/lib/supabase";
import {
  CreateSetSchema,
  IdSchema,
  INVALID_SET_MESSAGE,
  invalidRequest,
  saveFailed,
  serviceUnavailable,
  workoutFailure,
} from "@/lib/workout-api";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const id = IdSchema.safeParse(context.params.id);
  if (!id.success) return invalidRequest();
  const body = CreateSetSchema.safeParse(await readJson(context.request));
  if (!body.success) return invalidRequest(INVALID_SET_MESSAGE);

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return serviceUnavailable();

  try {
    const result = await createSet(supabase, id.data, body.data);
    if (!result.ok) return workoutFailure(result.code);
    return Response.json(result.set, { status: result.created ? 201 : 200 });
  } catch (error) {
    return saveFailed("set create", error);
  }
};
