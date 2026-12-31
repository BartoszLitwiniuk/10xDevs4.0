import { useState, useSyncExternalStore } from "react";

const storageKey = (workoutId: string) => `bartbell:continued:${workoutId}`;
const today = () => new Date().toDateString();

function readContinued(workoutId: string): boolean {
  try {
    return window.sessionStorage.getItem(storageKey(workoutId)) === today();
  } catch (_error) {
    // Storage can be blocked; the user is then asked again after a reload.
    return false;
  }
}

const subscribe = () => () => undefined;

/** Remembers for today, in this tab, that the user chose to continue a workout started on another day. */
export function useContinuedWorkout(workoutId: string | undefined) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const stored = useSyncExternalStore(
    subscribe,
    () => workoutId !== undefined && readContinued(workoutId),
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
