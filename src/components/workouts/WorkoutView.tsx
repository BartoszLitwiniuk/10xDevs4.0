import { useState } from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { useContinuedWorkout } from "@/components/hooks/useContinuedWorkout";
import { useWorkout, workoutErrorMessage } from "@/components/hooks/useWorkout";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ExerciseCard } from "@/components/workouts/ExerciseCard";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/workout-format";
import type { PlanDayDetail, Workout } from "@/types";

interface WorkoutViewProps {
  dayId: string;
  exercises: PlanDayDetail["exercises"];
  /** The unfinished workout of the day, otherwise the last finished one. */
  initialWorkout: Workout | null;
  /** Computed on the server: the unfinished workout started on an earlier calendar day. */
  startedOnAnotherDay: boolean;
}

export function WorkoutGone() {
  return (
    <Card className="gap-3 rounded-2xl p-4 backdrop-blur-xl">
      <h2 className="font-semibold">Ten trening już nie istnieje</h2>
      <p className="text-muted-foreground text-sm">Plan mógł zostać usunięty na innym urządzeniu lub w innej karcie.</p>
      <a href="/" className={cn(buttonVariants({ size: "touch" }))}>
        Wróć do planów
      </a>
    </Card>
  );
}

export function WorkoutView({ dayId, exercises, initialWorkout, startedOnAnotherDay }: WorkoutViewProps) {
  const state = useWorkout(dayId, initialWorkout);
  const { workout, sets, busy, actionError, hasPending, hasUnsaved } = state;
  const { continued, markContinued } = useContinuedWorkout(initialWorkout?.id);
  /** Open set form per exercise id. */
  const [openForms, setOpenForms] = useState<Record<string, string | null>>({});
  const hasOpenForm = Object.values(openForms).some((form) => form !== null);
  // Finishing or starting a workout would drop typed values, or sets that are not saved yet.
  const blocked = busy || hasPending || hasOpenForm;

  if (state.gone) return <WorkoutGone />;

  const finished = workout !== null && workout.finished_at !== null;
  const mustChoose =
    startedOnAnotherDay && !continued && workout !== null && !finished && workout.id === initialWorkout?.id;
  const inProgress = workout !== null && !finished && !mustChoose;

  const errorAlert = actionError && (
    <p role="alert" className="text-destructive flex items-start gap-2 text-sm">
      <CircleAlert className="size-5 shrink-0" />
      {workoutErrorMessage(actionError)}
    </p>
  );
  const blockedHint = (hasUnsaved || hasOpenForm) && (
    <p className="text-muted-foreground text-sm">
      {hasUnsaved ? "Najpierw zapisz lub usuń niezapisane serie." : "Najpierw zapisz lub anuluj otwartą serię."}
    </p>
  );
  const spinner = busy && <LoaderCircle className="animate-spin" />;

  return (
    <div className="flex flex-col gap-3">
      {/* Always rendered, so that screen readers announce the change of its text. */}
      <p role="status" className="sr-only">
        {state.announcement}
      </p>
      {state.sessionExpired && (
        <div role="alert" className="bg-popover sticky top-4 z-10 flex flex-col gap-3 rounded-2xl border p-4 text-sm">
          <p>
            Sesja wygasła. Zaloguj się w nowej karcie tym samym kontem, wróć tutaj i spróbuj ponownie. Nie zamykaj tej
            strony.
          </p>
          <a
            href="/auth/signin"
            target="_blank"
            rel="noopener"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }))}
          >
            Zaloguj się w nowej karcie
          </a>
        </div>
      )}

      {workout === null && (
        <>
          <Button type="button" size="touch" disabled={busy} onClick={() => void state.start()}>
            {spinner}
            Rozpocznij trening
          </Button>
          {errorAlert}
        </>
      )}

      {mustChoose && (
        <Card className="gap-3 rounded-2xl p-4 backdrop-blur-xl">
          <h2 className="font-semibold">Niezakończony trening z {formatDate(workout.started_at)}</h2>
          <p className="text-muted-foreground text-sm">Zapisane serie: {sets.length}. Co chcesz zrobić?</p>
          <Button type="button" size="touch" disabled={busy} onClick={markContinued}>
            Kontynuuj
          </Button>
          <Button
            type="button"
            size="touch"
            variant="outline"
            disabled={busy}
            onClick={() => void state.finishAndStart()}
          >
            {spinner}
            Zakończ tamten i zacznij nowy
          </Button>
          {errorAlert}
        </Card>
      )}

      {finished && (
        <Card className="gap-3 rounded-2xl p-4 backdrop-blur-xl">
          <h2 className="font-semibold">Ostatni trening: {formatDate(workout.started_at)}</h2>
          <p className="text-muted-foreground text-sm">Trening zakończony. Serie nadal możesz poprawić lub usunąć.</p>
          <Button type="button" size="touch" disabled={blocked} onClick={() => void state.start()}>
            {spinner}
            Rozpocznij nowy trening
          </Button>
          {blockedHint}
          {errorAlert}
        </Card>
      )}

      {exercises.length === 0 && (
        <p className="text-muted-foreground py-4 text-center">Ta jednostka nie ma żadnych ćwiczeń</p>
      )}
      {/* A set changed while the workout is being started or finished could be lost. */}
      <div inert={busy} className="flex flex-col gap-3">
        {exercises.map((exercise) => (
          <ExerciseCard
            // A new workout starts with all forms closed.
            key={`${workout?.id ?? "none"}-${exercise.id}`}
            exercise={exercise}
            sets={mustChoose ? [] : sets.filter((set) => set.exercise_id === exercise.id)}
            canAdd={inProgress}
            openForm={openForms[exercise.id] ?? null}
            onOpenFormChange={(form) => {
              setOpenForms((current) => ({ ...current, [exercise.id]: form }));
            }}
            onAdd={(values) => {
              state.addSet(exercise.id, values);
            }}
            onEdit={state.editSet}
            onDelete={state.deleteSet}
            onRetry={state.retrySet}
          />
        ))}
      </div>

      {inProgress && (
        <>
          <Button type="button" size="touch" disabled={blocked} onClick={() => void state.finish()}>
            {spinner}
            Zakończ trening
          </Button>
          {blockedHint}
          {errorAlert}
        </>
      )}
    </div>
  );
}
