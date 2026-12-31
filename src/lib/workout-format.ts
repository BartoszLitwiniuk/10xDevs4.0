// Parsing and display of set values, shared by the workout components.
import type { TargetSet, WorkoutSet } from "@/types";

/** "15 · 12 · 10 · 8"; "4 × ?" when no set has a number; "?" for each unknown set otherwise. */
export function formatTargetSets(sets: TargetSet[]): string {
  if (sets.every((set) => set.reps === null)) return `${sets.length} × ?`;
  return sets.map((set) => (set.reps === null ? "?" : String(set.reps))).join(" · ");
}

/** Weight typed by the user, with a comma or a dot; null when outside the API limits (0-999.99, 2 decimals). */
export function parseWeight(text: string): number | null {
  const trimmed = text.trim();
  return /^\d{1,3}([.,]\d{1,2})?$/.test(trimmed) ? Number(trimmed.replace(",", ".")) : null;
}

/** Whole number of reps from 1 to 999, otherwise null. */
export function parseReps(text: string): number | null {
  const trimmed = text.trim();
  return /^\d{1,3}$/.test(trimmed) && Number(trimmed) > 0 ? Number(trimmed) : null;
}

/** 22.5 -> "22,5"; the result is also valid input for parseWeight. */
export function formatWeight(weightKg: number): string {
  return String(weightKg).replace(".", ",");
}

/** "22,5 kg × 10"; weight 0 means no added load. */
export function formatSet({ weight_kg, reps }: Pick<WorkoutSet, "weight_kg" | "reps">): string {
  return `${weight_kg === 0 ? "bez obciążenia" : `${formatWeight(weight_kg)} kg`} × ${reps}`;
}

/**
 * Starting values of the form for the next set of an exercise: the weight of its previous set
 * in this workout and the plan target of that set number; empty when there is none.
 */
export function nextSetDefaults(
  targetSets: TargetSet[],
  sets: Pick<WorkoutSet, "weight_kg">[],
): { weight: string; reps: string } {
  const previous = sets.at(-1);
  const target = targetSets.at(sets.length)?.reps;
  return { weight: previous ? formatWeight(previous.weight_kg) : "", reps: target ? String(target) : "" };
}

// Fixed time zone: the server runs in UTC, and hydration must render the same text.
const dateFormat = new Intl.DateTimeFormat("pl-PL", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Warsaw",
});

export function formatDate(timestamp: string): string {
  return dateFormat.format(new Date(timestamp));
}
