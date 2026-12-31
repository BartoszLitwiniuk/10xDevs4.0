// Shared entities and DTOs for plan import, plan read models and workouts.

/** One target set of an exercise; `reps` is null when the plan gives no number (e.g. "4 sets close to failure"). */
export interface TargetSet {
  reps: number | null;
}

export interface ParsedExercise {
  name: string;
  target_sets: TargetSet[];
  note: string | null;
}

export interface ParsedDay {
  name: string;
  exercises: ParsedExercise[];
}

/** Parser output: structured plan plus input lines that could not be recognized. */
export interface ParsedPlan {
  days: ParsedDay[];
  unrecognized_lines: string[];
}

/** Plan list item (FR-002). */
export interface PlanSummary {
  id: string;
  name: string;
  created_at: string;
}

/** Plan view with its days (FR-008) and unrecognized lines (FR-004). */
export interface PlanDetail {
  id: string;
  name: string;
  unrecognized_lines: string[];
  days: {
    id: string;
    name: string;
    position: number;
  }[];
}

/** Day view with its exercises (FR-008). */
export interface PlanDayDetail {
  id: string;
  name: string;
  plan_id: string;
  plan_name: string;
  exercises: {
    id: string;
    name: string;
    position: number;
    target_sets: TargetSet[];
    note: string | null;
  }[];
}

/** Successful response of the plan import endpoint. */
export interface ImportPlanResponse {
  id: string;
}

/** One logged set; `weight_kg` 0 means no added load. */
export interface WorkoutSet {
  id: string;
  exercise_id: string;
  position: number;
  weight_kg: number;
  reps: number;
}

/** One execution of a plan day (FR-011); `finished_at` is null while it is in progress. */
export interface Workout {
  id: string;
  day_id: string;
  started_at: string;
  finished_at: string | null;
  sets: WorkoutSet[];
}

export interface StartWorkoutRequest {
  day_id: string;
}

/** `id` comes from the browser, so repeating a failed save cannot create a duplicate. */
export type CreateSetRequest = WorkoutSet;

export type UpdateSetRequest = Pick<WorkoutSet, "weight_kg" | "reps">;

/** JSON error body returned by API routes; `code` is snake_case. */
export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}
