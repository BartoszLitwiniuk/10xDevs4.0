import { useEffect, useState } from "react";
import { isApiError, readJson } from "@/lib/api-error";
import type { CreateSetRequest, StartWorkoutRequest, UpdateSetRequest, Workout, WorkoutSet } from "@/types";

/** `code`/`message` come from the API, or `code` is a client-side code and `message` is null. */
export interface WorkoutError {
  code: string;
  message: string | null;
}

export interface SetState extends WorkoutSet {
  status: "saved" | "saving" | "unsaved";
  /** What the last request tried to do; "Ponów" repeats it. */
  operation: "save" | "delete";
  /** False until the server confirms the first save, so a retry knows whether to create or update. */
  created: boolean;
  error: WorkoutError | null;
}

/** Repeating the save cannot help: the workout is closed, or the set or its plan is gone. */
export function isFinalFailure(set: SetState): boolean {
  return set.error?.code === "workout_finished" || set.error?.code === "set_not_found";
}

type WorkoutInfo = Omit<Workout, "sets">;
type Result = { ok: true; body: unknown } | { ok: false; error: WorkoutError };

/** A weak signal must not leave a set "saving" for long; a retry is safe, because the browser chooses the set id. */
const TIMEOUT_MS = 10_000;

// API errors carry their own Polish message; these cover errors raised in the browser and the expired session.
const CLIENT_MESSAGES: Partial<Record<string, string>> = {
  network_error: "Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.",
  unauthorized: "Sesja wygasła.",
};

export function workoutErrorMessage(error: WorkoutError): string {
  const message = CLIENT_MESSAGES[error.code] ?? error.message ?? "Nie udało się zapisać zmiany. Spróbuj ponownie.";
  return `${message} (kod: ${error.code})`;
}

/** Sends one request, without automatic retries. */
async function send(method: "POST" | "PATCH" | "DELETE", path: string, json?: unknown): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: json === undefined ? undefined : { "Content-Type": "application/json" },
      body: json === undefined ? undefined : JSON.stringify(json),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (_error) {
    return { ok: false, error: { code: "network_error", message: null } };
  }
  const body = response.status === 204 ? null : await readJson(response);
  if (response.ok) return { ok: true, body };
  return {
    ok: false,
    error: isApiError(body)
      ? { code: body.error.code, message: body.error.message }
      : { code: "unexpected_response", message: null },
  };
}

function isWorkout(value: unknown): value is Workout {
  return typeof value === "object" && value !== null && "id" in value && "sets" in value && Array.isArray(value.sets);
}

function toSavedSets(sets: WorkoutSet[]): SetState[] {
  return sets.map((set) => ({ ...set, status: "saved", operation: "save", created: true, error: null }));
}

function toInfo({ id, day_id, started_at, finished_at }: Workout): WorkoutInfo {
  return { id, day_id, started_at, finished_at };
}

/** State of the workout of one day: every change is sent at once and each set shows whether it is saved. */
export function useWorkout(dayId: string, initial: Workout | null) {
  const [workout, setWorkout] = useState<WorkoutInfo | null>(initial && toInfo(initial));
  const [sets, setSets] = useState<SetState[]>(() => toSavedSets(initial?.sets ?? []));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<WorkoutError | null>(null);
  const [gone, setGone] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  /** Progress of the last set change for screen readers; failures are announced by the set row. */
  const [announcement, setAnnouncement] = useState("");

  const hasUnsaved = sets.some((set) => set.status === "unsaved");
  const hasPending = hasUnsaved || sets.some((set) => set.status === "saving");

  useEffect(() => {
    if (!hasPending || gone) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [hasPending, gone]);

  /** Updates the state that any response can change. */
  function track(result: Result): Result {
    const code = result.ok ? null : result.error.code;
    if (code === "workout_not_found" || code === "day_not_found") setGone(true);
    // A network error says nothing about the session.
    if (code !== "network_error") setSessionExpired(code === "unauthorized");
    return result;
  }

  function patchSet(id: string, patch: Partial<SetState>) {
    setSets((current) => current.map((set) => (set.id === id ? { ...set, ...patch } : set)));
  }

  async function sendSave(workoutId: string, set: SetState) {
    setAnnouncement("Zapisuję serię…");
    const values: UpdateSetRequest = { weight_kg: set.weight_kg, reps: set.reps };
    const create: CreateSetRequest = { id: set.id, exercise_id: set.exercise_id, position: set.position, ...values };
    const result = track(
      set.created
        ? await send("PATCH", `/api/workout-sets/${set.id}`, values)
        : await send("POST", `/api/workouts/${workoutId}/sets`, create),
    );
    patchSet(set.id, result.ok ? { status: "saved", created: true } : { status: "unsaved", error: result.error });
    setAnnouncement(result.ok ? "Seria zapisana." : "");
  }

  async function sendDelete(id: string) {
    setAnnouncement("Usuwam serię…");
    const result = track(await send("DELETE", `/api/workout-sets/${id}`));
    // Already gone is what the user asked for; it is also the answer for a set that was never saved.
    if (result.ok || result.error.code === "set_not_found") {
      setSets((current) => current.filter((set) => set.id !== id));
      setAnnouncement("Seria usunięta.");
    } else {
      setAnnouncement("");
      patchSet(id, { status: "unsaved", error: result.error });
    }
  }

  function addSet(exerciseId: string, values: UpdateSetRequest) {
    if (!workout) return;
    const positions = sets.filter((set) => set.exercise_id === exerciseId).map((set) => set.position);
    const set: SetState = {
      id: crypto.randomUUID(),
      exercise_id: exerciseId,
      position: Math.max(-1, ...positions) + 1,
      ...values,
      status: "saving",
      operation: "save",
      created: false,
      error: null,
    };
    setSets((current) => [...current, set]);
    void sendSave(workout.id, set);
  }

  function editSet(set: SetState, values: UpdateSetRequest) {
    if (!workout) return;
    const next: SetState = { ...set, ...values, status: "saving", operation: "save", error: null };
    patchSet(set.id, next);
    void sendSave(workout.id, next);
  }

  function deleteSet(set: SetState) {
    patchSet(set.id, { status: "saving", operation: "delete", error: null });
    void sendDelete(set.id);
  }

  function retrySet(set: SetState) {
    if (set.operation === "delete") deleteSet(set);
    else editSet(set, { weight_kg: set.weight_kg, reps: set.reps });
  }

  async function requestStart() {
    const body: StartWorkoutRequest = { day_id: dayId };
    const result = track(await send("POST", "/api/workouts", body));
    if (!result.ok) {
      setActionError(result.error);
    } else if (isWorkout(result.body)) {
      setWorkout(toInfo(result.body));
      setSets(toSavedSets(result.body.sets));
    } else {
      setActionError({ code: "unexpected_response", message: null });
    }
  }

  async function requestFinish(current: WorkoutInfo): Promise<boolean> {
    const result = track(await send("POST", `/api/workouts/${current.id}/finish`));
    if (!result.ok) {
      setActionError(result.error);
      return false;
    }
    const body = result.body as { finished_at?: string } | null;
    setWorkout({ ...current, finished_at: body?.finished_at ?? new Date().toISOString() });
    return true;
  }

  async function run(action: () => Promise<unknown>) {
    if (busy || hasPending) return;
    setBusy(true);
    setActionError(null);
    await action();
    setBusy(false);
  }

  return {
    workout,
    sets,
    busy,
    actionError,
    gone,
    sessionExpired,
    announcement,
    hasUnsaved,
    hasPending,
    addSet,
    editSet,
    deleteSet,
    retrySet,
    start: () => run(requestStart),
    finish: () => run(async () => workout && requestFinish(workout)),
    /** When the start fails, the finished workout stays on screen with its own start button. */
    finishAndStart: () =>
      run(async () => {
        if (workout && (await requestFinish(workout))) await requestStart();
      }),
  };
}
