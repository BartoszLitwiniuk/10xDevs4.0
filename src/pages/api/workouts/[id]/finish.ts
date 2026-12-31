import type { APIRoute } from "astro";
import { finishWorkout } from "@/lib/services/workouts";
import { createClient } from "@/lib/supabase";
import { IdSchema, invalidRequest, saveFailed, serviceUnavailable, workoutFailure } from "@/lib/workout-api";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const id = IdSchema.safeParse(context.params.id);
  if (!id.success) return invalidRequest();

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return serviceUnavailable();

  try {
    const result = await finishWorkout(supabase, id.data);
    if (!result.ok) return workoutFailure(result.code);
    return Response.json({ finished_at: result.finished_at });
  } catch (error) {
    return saveFailed("workout finish", error);
  }
};
