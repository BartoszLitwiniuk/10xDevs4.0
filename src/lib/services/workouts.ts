// Workout persistence: starting and finishing a workout and changing its sets.
// All calls use the caller's RLS-scoped client, so a user only ever reaches their own workouts.
// Expected outcomes are returned as codes; unexpected database errors are thrown.
import type { TypedSupabaseClient } from "@/lib/supabase";
import type { CreateSetRequest, UpdateSetRequest, Workout, WorkoutSet } from "@/types";

export type WorkoutFailureCode = "day_not_found" | "workout_not_found" | "workout_finished" | "set_not_found";

interface Failure<Code extends WorkoutFailureCode> {
  ok: false;
  code: Code;
}

const SET_COLUMNS = "id, exercise_id, position, weight_kg, reps";
const WORKOUT_COLUMNS = `id, day_id, started_at, finished_at, workout_sets(${SET_COLUMNS})` as const;

const UNIQUE_VIOLATION = "23505";

/**
 * Shorter than the browser's 10 s limit for a set change: a write should not land after the user was told
 * that it failed and changed the set again. Postgres also cancels each statement of a user after 8 s.
 */
const SET_WRITE_TIMEOUT_MS = 8_000;

/**
 * The parent row is gone or not the caller's. RLS reports it first (42501);
 * the foreign key (23503) only when the parent disappears during the insert.
 */
function isParentMissing(code: string): boolean {
  return code === "42501" || code === "23503";
}

/** The unfinished workout of a day, otherwise the one finished last; null when the day has none. */
export async function getDayWorkout(supabase: TypedSupabaseClient, dayId: string): Promise<Workout | null> {
  const { data, error } = await supabase
    .from("workouts")
    .select(WORKOUT_COLUMNS)
    .eq("day_id", dayId)
    .order("finished_at", { ascending: false, nullsFirst: true })
    .order("started_at", { ascending: false })
    .order("position", { referencedTable: "workout_sets", ascending: true })
    .order("created_at", { referencedTable: "workout_sets", ascending: true })
    .order("id", { referencedTable: "workout_sets", ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`getDayWorkout failed: ${error.message}`);
  if (!data) return null;
  const { workout_sets: sets, ...workout } = data;
  return { ...workout, sets };
}

/** Starts a workout; when the day already has an unfinished one, returns that one (`created: false`). */
export async function startWorkout(
  supabase: TypedSupabaseClient,
  dayId: string,
): Promise<{ ok: true; workout: Workout; created: boolean } | Failure<"day_not_found">> {
  const { data, error } = await supabase
    .from("workouts")
    .insert({ day_id: dayId })
    .select("id, day_id, started_at, finished_at")
    .single();
  if (!error) return { ok: true, workout: { ...data, sets: [] }, created: true };
  if (isParentMissing(error.code)) return { ok: false, code: "day_not_found" };
  if (error.code !== UNIQUE_VIOLATION) throw new Error(`startWorkout failed: ${error.message}`);

  const existing = await getDayWorkout(supabase, dayId);
  // Finished or deleted in the meantime: report an error, the user can start again.
  if (existing?.finished_at !== null) throw new Error("startWorkout failed: unfinished workout disappeared");
  return { ok: true, workout: existing, created: false };
}

/** Closes a workout; repeating it keeps the original finish time. */
export async function finishWorkout(
  supabase: TypedSupabaseClient,
  workoutId: string,
): Promise<{ ok: true; finished_at: string } | Failure<"workout_not_found">> {
  const { data: finished, error } = await supabase
    .from("workouts")
    .update({ finished_at: new Date().toISOString() })
    .eq("id", workoutId)
    .is("finished_at", null)
    .select("finished_at")
    .maybeSingle();
  if (error) throw new Error(`finishWorkout failed: ${error.message}`);
  if (finished?.finished_at) return { ok: true, finished_at: finished.finished_at };

  const finishedAt = (await getFinishState(supabase, workoutId))?.finished_at;
  return finishedAt ? { ok: true, finished_at: finishedAt } : { ok: false, code: "workout_not_found" };
}

async function getFinishState(supabase: TypedSupabaseClient, workoutId: string) {
  const { data, error } = await supabase.from("workouts").select("finished_at").eq("id", workoutId).maybeSingle();
  if (error) throw new Error(`getFinishState failed: ${error.message}`);
  return data;
}

/**
 * Saves a set under the id chosen by the browser. A repeated id means a retry after a lost response:
 * the stored weight and reps are overwritten, because the user may have edited the set before retrying.
 */
export async function createSet(
  supabase: TypedSupabaseClient,
  workoutId: string,
  input: CreateSetRequest,
): Promise<
  { ok: true; set: WorkoutSet; created: boolean } | Failure<"workout_not_found" | "workout_finished" | "set_not_found">
> {
  const signal = AbortSignal.timeout(SET_WRITE_TIMEOUT_MS);
  const { data, error } = await supabase
    .from("workout_sets")
    .insert({
      id: input.id,
      workout_id: workoutId,
      exercise_id: input.exercise_id,
      position: input.position,
      weight_kg: input.weight_kg,
      reps: input.reps,
    })
    .select(SET_COLUMNS)
    .abortSignal(signal)
    .single();
  if (!error) return { ok: true, set: data, created: true };

  if (isParentMissing(error.code)) {
    const workout = await getFinishState(supabase, workoutId);
    return { ok: false, code: workout?.finished_at ? "workout_finished" : "workout_not_found" };
  }
  if (error.code !== UNIQUE_VIOLATION) throw new Error(`createSet failed: ${error.message}`);

  const { data: updated, error: updateError } = await supabase
    .from("workout_sets")
    .update({ weight_kg: input.weight_kg, reps: input.reps })
    .eq("id", input.id)
    .eq("workout_id", workoutId)
    .eq("exercise_id", input.exercise_id)
    .select(SET_COLUMNS)
    .abortSignal(signal)
    .maybeSingle();
  if (updateError) throw new Error(`createSet retry failed: ${updateError.message}`);
  return updated ? { ok: true, set: updated, created: false } : { ok: false, code: "set_not_found" };
}

/** Changes weight and reps; allowed also after the workout is finished (FR-012). */
export async function updateSet(
  supabase: TypedSupabaseClient,
  setId: string,
  input: UpdateSetRequest,
): Promise<{ ok: true; set: WorkoutSet } | Failure<"set_not_found">> {
  const { data, error } = await supabase
    .from("workout_sets")
    .update({ weight_kg: input.weight_kg, reps: input.reps })
    .eq("id", setId)
    .select(SET_COLUMNS)
    .abortSignal(AbortSignal.timeout(SET_WRITE_TIMEOUT_MS))
    .maybeSingle();
  if (error) throw new Error(`updateSet failed: ${error.message}`);
  return data ? { ok: true, set: data } : { ok: false, code: "set_not_found" };
}

/** Deletes a set; the workout stays even when this was its last set. */
export async function deleteSet(
  supabase: TypedSupabaseClient,
  setId: string,
): Promise<{ ok: true } | Failure<"set_not_found">> {
  // DELETE under RLS does not report a missing row, so ask for the deleted id.
  const { data, error } = await supabase
    .from("workout_sets")
    .delete()
    .eq("id", setId)
    .select("id")
    .abortSignal(AbortSignal.timeout(SET_WRITE_TIMEOUT_MS))
    .maybeSingle();
  if (error) throw new Error(`deleteSet failed: ${error.message}`);
  return data ? { ok: true } : { ok: false, code: "set_not_found" };
}

// en-CA formats a date as YYYY-MM-DD.
const warsawDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" });

/** True when the workout started on a different calendar day in Poland than `now`. */
export function startedOnAnotherDay(startedAt: string, now: Date): boolean {
  return warsawDate.format(new Date(startedAt)) !== warsawDate.format(now);
}
