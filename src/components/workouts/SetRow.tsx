import { CircleAlert, LoaderCircle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { workoutErrorMessage, type SetState } from "@/components/hooks/useWorkout";
import { cn } from "@/lib/utils";
import { formatSet } from "@/lib/workout-format";

interface SetRowProps {
  /** 1-based number of the set within its exercise. */
  number: number;
  set: SetState;
  /** Moves the focus back here after the edit form closes. */
  autoFocus?: boolean;
  onEdit?: () => void;
  onRetry?: () => void;
}

export function SetRow({ number, set, autoFocus = false, onEdit, onRetry }: SetRowProps) {
  const saving = set.status === "saving";
  const unsaved = set.status === "unsaved";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button
          type="button"
          size="touch"
          variant="secondary"
          autoFocus={autoFocus}
          // Not `disabled`: the row keeps the focus while it is being saved.
          aria-disabled={saving}
          onClick={saving ? undefined : onEdit}
          className={cn("flex-1 justify-between border", saving && "opacity-50", unsaved && "border-destructive")}
        >
          <span>
            <span className="text-muted-foreground font-normal">{number}.</span> {formatSet(set)}
          </span>
          {saving ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <>
              <span className="sr-only">Edytuj</span>
              <Pencil className="text-muted-foreground" />
            </>
          )}
        </Button>
        {unsaved && (
          <Button type="button" size="touch" variant="outline" onClick={onRetry}>
            Ponów
          </Button>
        )}
      </div>
      {/* Always rendered, so that screen readers announce the change of its text. */}
      <p role="status" className="sr-only">
        {saving && (set.operation === "delete" ? "Usuwam serię…" : "Zapisuję serię…")}
      </p>
      {unsaved && (
        <p role="alert" className="text-destructive flex items-start gap-2 text-sm">
          <CircleAlert className="size-5 shrink-0" />
          <span>
            <strong>{set.operation === "delete" ? "Nieusunięta." : "Niezapisana."}</strong>{" "}
            {set.error && workoutErrorMessage(set.error)}
          </span>
        </p>
      )}
    </div>
  );
}
