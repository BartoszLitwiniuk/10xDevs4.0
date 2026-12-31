import { useState, useSyncExternalStore } from "react";
import { formatDate } from "@/lib/workout-format";

const storageKey = (workoutId: string) => `bartbell:continued:${workoutId}`;
/** Calendar date in Europe/Warsaw, like `startedOnAnotherDay` on the server. */
const today = () => formatDate(new Date().toISOString());

function readContinued(workoutId: string, date: string): boolean {
  try {
    return window.sessionStorage.getItem(storageKey(workoutId)) === date;
  } catch (_error) {
    // Storage can be blocked; the user is then asked again after a reload.
    return false;
  }
}

const subscribe = () => () => undefined;

/** Remembers for today, in this tab, that the user chose to continue a workout started on another day. */
export function useContinuedWorkout(workoutId: string | undefined) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  // Fixed for the page load, so the question cannot come back during a workout that runs past midnight.
  const [loadedOn] = useState(today);
  const stored = useSyncExternalStore(
    subscribe,
    () => workoutId !== undefined && readContinued(workoutId, loadedOn),
    () => false,
  );

  function markContinued() {
    if (workoutId === undefined) return;
    setChosenId(workoutId);
    try {
      window.sessionStorage.setItem(storageKey(workoutId), today());
    } catch (_error) {
      // The choice still holds until the page is reloaded.
    }
  }

  return { continued: stored || (workoutId !== undefined && chosenId === workoutId), markContinued };
}
