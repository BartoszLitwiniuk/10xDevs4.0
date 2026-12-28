// Plan persistence and read models. All calls use the caller's RLS-scoped client,
// so a user only ever reaches their own plans.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ParsedPlan, PlanDayDetail, PlanDetail, PlanSummary, TargetSet } from "@/types";

/** Saves a parsed plan atomically via create_plan (all rows or none). */
export async function savePlan(
  supabase: SupabaseClient,
  plan: ParsedPlan,
): Promise<{ id: string } | { error: string }> {
  // Without generated DB types rpc() data is `any`; narrow it from unknown.
  const response = await supabase.rpc("create_plan", {
    p_days: plan.days,
    p_unrecognized: plan.unrecognized_lines,
  });
  if (response.error) return { error: response.error.message };
  const data: unknown = response.data;
  if (typeof data !== "string") return { error: "create_plan returned no id" };
  return { id: data };
}

/** The user's plans, newest first (FR-002). */
export async function listPlans(supabase: SupabaseClient): Promise<PlanSummary[]> {
  const { data, error } = await supabase
    .from("plans")
    .select("id, name, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listPlans failed: ${error.message}`);
  return data;
}

interface PlanRow {
  id: string;
  name: string;
  unrecognized_lines: string[] | null;
  plan_days: { id: string; name: string; position: number }[];
}

/** One plan with its days ordered by position; null when not found or not owned. */
export async function getPlan(supabase: SupabaseClient, id: string): Promise<PlanDetail | null> {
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
  const row: PlanRow = data;
  return {
    id: row.id,
    name: row.name,
    unrecognized_lines: row.unrecognized_lines ?? [],
    days: row.plan_days,
  };
}

interface DayRow {
  id: string;
  name: string;
  plan_id: string;
  plans: { name: string } | null;
  plan_exercises: { id: string; name: string; position: number; target_sets: unknown; note: string | null }[];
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
  supabase: SupabaseClient,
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
  // Without generated DB types the to-one embed `plans(name)` is inferred as an array; at runtime it is an object.
  const row = data as unknown as DayRow;
  if (!row.plans) return null;
  return {
    id: row.id,
    name: row.name,
    plan_id: row.plan_id,
    plan_name: row.plans.name,
    exercises: row.plan_exercises.map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      position: exercise.position,
      target_sets: toTargetSets(exercise.target_sets),
      note: exercise.note,
    })),
  };
}
