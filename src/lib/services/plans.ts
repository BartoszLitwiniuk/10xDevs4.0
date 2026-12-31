// Plan persistence and read models. All calls use the caller's RLS-scoped client,
// so a user only ever reaches their own plans.
import type { TypedSupabaseClient } from "@/lib/supabase";
import type { ParsedPlan, PlanDayDetail, PlanDetail, PlanSummary, TargetSet } from "@/types";

/** Saves a parsed plan atomically via create_plan (all rows or none). */
export async function savePlan(
  supabase: TypedSupabaseClient,
  plan: ParsedPlan,
): Promise<{ id: string } | { error: string }> {
  // Map to plain objects matching the create_plan contract (also keeps interfaces out of the `Json` type).
  const days = plan.days.map((day) => ({
    name: day.name,
    exercises: day.exercises.map((exercise) => ({
      name: exercise.name,
      target_sets: exercise.target_sets.map((set) => ({ reps: set.reps })),
      note: exercise.note,
    })),
  }));
  const { data, error } = await supabase.rpc("create_plan", {
    p_days: days,
    p_unrecognized: plan.unrecognized_lines,
  });
  if (error) return { error: error.message };
  return { id: data };
}

/** The user's plans, newest first (FR-002). */
export async function listPlans(supabase: TypedSupabaseClient): Promise<PlanSummary[]> {
  const { data, error } = await supabase
    .from("plans")
    .select("id, name, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listPlans failed: ${error.message}`);
  return data;
}

/** One plan with its days ordered by position; null when not found or not owned. */
export async function getPlan(supabase: TypedSupabaseClient, id: string): Promise<PlanDetail | null> {
  const { data, error } = await supabase
    .from("plans")
    .select("id, name, unrecognized_lines, plan_days(id, name, position)")
    .eq("id", id)
    .order("position", { referencedTable: "plan_days", ascending: true })
    .maybeSingle();
  if (error) {
    // An invalid uuid in the URL is "not found", not a server error.
    if (error.code === "22P02") return null;
    throw new Error(`getPlan failed: ${error.message}`);
  }
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    unrecognized_lines: data.unrecognized_lines,
    days: data.plan_days,
  };
}

/** Deletes a plan with its days and exercises (FR-007); false when not found or not owned. */
export async function deletePlan(supabase: TypedSupabaseClient, id: string): Promise<boolean> {
  // Under RLS a DELETE that matches no row is not an error, so ask for the deleted ids back.
  const { data, error } = await supabase.from("plans").delete().eq("id", id).select("id");
  if (error) throw new Error(`deletePlan failed: ${error.message}`);
  return data.length > 0;
}

function toTargetSets(value: unknown): TargetSet[] {
  if (!Array.isArray(value)) return [];
  return value.map((set: unknown) => {
    const reps = typeof set === "object" && set !== null ? (set as { reps?: unknown }).reps : null;
    return { reps: typeof reps === "number" && Number.isInteger(reps) ? reps : null };
  });
}

/** One day of a plan with its exercises ordered by position; null when not found, not owned or not in that plan. */
export async function getPlanDay(
  supabase: TypedSupabaseClient,
  planId: string,
  dayId: string,
): Promise<PlanDayDetail | null> {
  const { data, error } = await supabase
    .from("plan_days")
    .select("id, name, plan_id, plans(name), plan_exercises(id, name, position, target_sets, note)")
    .eq("id", dayId)
    .eq("plan_id", planId)
    .order("position", { referencedTable: "plan_exercises", ascending: true })
    .maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new Error(`getPlanDay failed: ${error.message}`);
  }
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    plan_id: data.plan_id,
    plan_name: data.plans.name,
    exercises: data.plan_exercises.map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      position: exercise.position,
      target_sets: toTargetSets(exercise.target_sets),
      note: exercise.note,
    })),
  };
}
