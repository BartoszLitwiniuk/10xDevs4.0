import type { APIRoute } from "astro";
import { readJson } from "@/lib/api-error";
import { deleteSet, updateSet } from "@/lib/services/workouts";
import { createClient } from "@/lib/supabase";
import {
  IdSchema,
  INVALID_SET_MESSAGE,
  invalidRequest,
  saveFailed,
  serviceUnavailable,
  UpdateSetSchema,
  workoutFailure,
} from "@/lib/workout-api";

export const prerender = false;

export const PATCH: APIRoute = async (context) => {
  const id = IdSchema.safeParse(context.params.id);
  if (!id.success) return invalidRequest();
  const body = UpdateSetSchema.safeParse(await readJson(context.request));
  if (!body.success) return invalidRequest(INVALID_SET_MESSAGE);

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return serviceUnavailable();

  try {
    const result = await updateSet(supabase, id.data, body.data);
    return result.ok ? Response.json(result.set) : workoutFailure(result.code);
  } catch (error) {
    return saveFailed("set update", error);
  }
};

export const DELETE: APIRoute = async (context) => {
  const id = IdSchema.safeParse(context.params.id);
  if (!id.success) return invalidRequest();

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return serviceUnavailable();

  try {
    const result = await deleteSet(supabase, id.data);
    return result.ok ? new Response(null, { status: 204 }) : workoutFailure(result.code);
  } catch (error) {
    return saveFailed("set delete", error);
  }
};
