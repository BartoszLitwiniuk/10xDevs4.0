import { useId, useState, type SubmitEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseReps, parseWeight } from "@/lib/workout-format";
import type { UpdateSetRequest } from "@/types";

interface SetFormProps {
  /** Accessible name of the form, e.g. "Seria 2". */
  label: string;
  initialWeight: string;
  initialReps: string;
  onSave: (values: UpdateSetRequest) => void;
  onCancel: () => void;
  /** Only for an existing set; deletes at once, without a confirmation. */
  onDelete?: () => void;
  /** Shows validation errors before the first submit (kitchen sink). */
  initiallySubmitted?: boolean;
}

export function SetForm({
  label,
  initialWeight,
  initialReps,
  onSave,
  onCancel,
  onDelete,
  initiallySubmitted = false,
}: SetFormProps) {
  const id = useId();
  const [weightText, setWeightText] = useState(initialWeight);
  const [repsText, setRepsText] = useState(initialReps);
  const [submitted, setSubmitted] = useState(initiallySubmitted);

  const weight = parseWeight(weightText);
  const reps = parseReps(repsText);
  const weightInvalid = submitted && weight === null;
  const repsInvalid = submitted && reps === null;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (weight === null || reps === null) return;
    onSave({ weight_kg: weight, reps });
  }

  // Focus the first thing to do: an empty field, or "Zapisz" when both are filled in (no keyboard on the phone).
  const focus = initialWeight === "" ? "weight" : initialReps === "" ? "reps" : "save";

  return (
    <form
      noValidate
      aria-label={label}
      onSubmit={handleSubmit}
      className="bg-secondary flex flex-col gap-3 rounded-lg border p-3"
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-weight`} className="text-muted-foreground text-sm">
            Ciężar (kg)
          </label>
          <Input
            id={`${id}-weight`}
            inputMode="decimal"
            autoComplete="off"
            autoFocus={focus === "weight"}
            value={weightText}
            onChange={(event) => {
              setWeightText(event.target.value);
            }}
            aria-invalid={weightInvalid}
            aria-describedby={weightInvalid ? `${id}-weight-error` : undefined}
            className="h-12 text-lg md:text-lg"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-reps`} className="text-muted-foreground text-sm">
            Powtórzenia
          </label>
          <Input
            id={`${id}-reps`}
            inputMode="numeric"
            autoComplete="off"
            autoFocus={focus === "reps"}
            value={repsText}
            onChange={(event) => {
              setRepsText(event.target.value);
            }}
            aria-invalid={repsInvalid}
            aria-describedby={repsInvalid ? `${id}-reps-error` : undefined}
            className="h-12 text-lg md:text-lg"
          />
        </div>
      </div>
      {weightInvalid && (
        <p id={`${id}-weight-error`} role="alert" className="text-destructive text-sm">
          Podaj ciężar od 0 do 999,99 kg (najwyżej 2 miejsca po przecinku). 0 oznacza ćwiczenie bez obciążenia.
        </p>
      )}
      {repsInvalid && (
        <p id={`${id}-reps-error`} role="alert" className="text-destructive text-sm">
          Podaj liczbę powtórzeń od 1 do 999.
        </p>
      )}
      <div className="flex gap-3">
        <Button type="submit" size="touch" autoFocus={focus === "save"} className="flex-1">
          Zapisz
        </Button>
        <Button type="button" size="touch" variant="outline" onClick={onCancel} className="flex-1">
          Anuluj
        </Button>
      </div>
      {onDelete && (
        <Button type="button" size="touch" variant="ghost" onClick={onDelete} className="text-destructive">
          <Trash2 />
          Usuń serię
        </Button>
      )}
    </form>
  );
}
