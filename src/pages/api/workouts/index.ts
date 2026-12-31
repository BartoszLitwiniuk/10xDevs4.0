import type { APIRoute } from "astro";
import { readJson } from "@/lib/api-error";
import { startWorkout } from "@/lib/services/workouts";
import { createClient } from "@/lib/supabase";
import { invalidRequest, saveFailed, serviceUnavailable, StartWorkoutSchema, workoutFailure } from "@/lib/workout-api";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const body = StartWorkoutSchema.safeParse(await readJson(context.request));
  if (!body.success) return invalidRequest();

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) return serviceUnavailable();

  try {
    const result = await startWorkout(supabase, body.data.day_id);
    if (!result.ok) return workoutFailure(result.code);
    return Response.json(result.workout, { status: result.created ? 201 : 200 });
  } catch (error) {
    return saveFailed("workout start", error);
  }
};
