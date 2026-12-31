// Request schemas and error responses shared by the workout API routes.
import { z } from "astro/zod";
import { apiError } from "@/lib/api-error";
import type { WorkoutFailureCode } from "@/lib/services/workouts";

export const IdSchema = z.uuid();

export const StartWorkoutSchema = z.object({ day_id: IdSchema });

export const UpdateSetSchema = z.object({
  weight_kg: z
    .number()
    .min(0)
    .max(999.99)
    .refine((value) => Math.round(value * 100) / 100 === value),
  reps: z.int().min(1).max(999),
});

export const CreateSetSchema = UpdateSetSchema.extend({
  id: IdSchema,
  exercise_id: IdSchema,
  // Upper bound of a Postgres int.
  position: z.int().min(0).max(2_147_483_647),
});

const FAILURES: Record<WorkoutFailureCode, { status: number; message: string }> = {
  day_not_found: { status: 404, message: "Nie znaleziono tej jednostki. Plan mógł zostać usunięty." },
  workout_not_found: { status: 404, message: "Ten trening już nie istnieje. Plan mógł zostać usunięty." },
  workout_finished: { status: 409, message: "Trening jest już zakończony, tej serii nie da się dodać." },
  set_not_found: { status: 404, message: "Ta seria już nie istnieje. Mogła zostać usunięta razem z planem." },
};

export function workoutFailure(code: WorkoutFailureCode): Response {
  return apiError(FAILURES[code].status, code, FAILURES[code].message);
}

export function invalidRequest(message = "Nieprawidłowe dane żądania."): Response {
  return apiError(400, "validation_error", message);
}

export const INVALID_SET_MESSAGE =
  "Podaj ciężar od 0 do 999,99 kg (najwyżej 2 miejsca po przecinku) i od 1 do 999 powtórzeń.";

export function serviceUnavailable(): Response {
  return apiError(503, "service_unavailable", "Usługa jest chwilowo niedostępna. Spróbuj później.");
}

/** Logs an unexpected error (without user data) and returns 500 `save_failed`. */
export function saveFailed(operation: string, error: unknown): Response {
  console.error(`${operation} failed`, error instanceof Error ? error.message : error);
  return apiError(500, "save_failed", "Nie udało się zapisać zmiany. Spróbuj ponownie.");
}
