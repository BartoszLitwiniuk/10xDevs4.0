// Shared entities and DTOs for plan import and plan read models.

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

/** JSON error body returned by API routes; `code` is snake_case. */
export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}
