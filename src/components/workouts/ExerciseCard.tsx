import { useState } from "react";
import { Plus } from "lucide-react";
import type { SetState } from "@/components/hooks/useWorkout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SetForm } from "@/components/workouts/SetForm";
import { SetRow } from "@/components/workouts/SetRow";
import { formatTargetSets, formatWeight, nextSetDefaults } from "@/lib/workout-format";
import type { PlanDayDetail, UpdateSetRequest } from "@/types";

interface ExerciseCardProps {
  exercise: PlanDayDetail["exercises"][number];
  sets: SetState[];
  /** False when there is no workout in progress; existing sets can still be edited. */
  canAdd: boolean;
  onAdd: (values: UpdateSetRequest) => void;
  onEdit: (set: SetState, values: UpdateSetRequest) => void;
  onDelete: (set: SetState) => void;
  onRetry: (set: SetState) => void;
}

const NEW_SET = "new";

export function ExerciseCard({ exercise, sets, canAdd, onAdd, onEdit, onDelete, onRetry }: ExerciseCardProps) {
  /** The one open form: NEW_SET or the id of the edited set. */
  const [openForm, setOpenForm] = useState<string | null>(null);
  /** Where the focus goes when a form closes: NEW_SET means the "Dodaj serię" button. */
  const [returnFocus, setReturnFocus] = useState<string | null>(null);

  function closeForm(focus: string) {
    setOpenForm(null);
    setReturnFocus(focus);
  }

  const defaults = nextSetDefaults(exercise.target_sets, sets);

  return (
    <Card className="gap-3 rounded-2xl p-4 backdrop-blur-xl">
      <div>
        <h2 className="font-semibold wrap-anywhere">{exercise.name}</h2>
        <p className="mt-1 text-lg">{formatTargetSets(exercise.target_sets)}</p>
        {exercise.note && <p className="text-muted-foreground mt-1 text-sm wrap-anywhere">{exercise.note}</p>}
      </div>

      {sets.length > 0 && (
        <ol className="flex flex-col gap-2">
          {sets.map((set, index) => (
            <li key={set.id}>
              {openForm === set.id ? (
                <SetForm
                  label={`Seria ${index + 1}`}
                  initialWeight={formatWeight(set.weight_kg)}
                  initialReps={String(set.reps)}
                  onSave={(values) => {
                    closeForm(set.id);
                    onEdit(set, values);
                  }}
                  onCancel={() => {
                    closeForm(set.id);
                  }}
                  onDelete={() => {
                    closeForm(NEW_SET);
                    onDelete(set);
                  }}
                />
              ) : (
                <SetRow
                  number={index + 1}
                  set={set}
                  autoFocus={returnFocus === set.id}
                  onEdit={() => {
                    setOpenForm(set.id);
                  }}
                  onRetry={() => {
                    onRetry(set);
                  }}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      {canAdd &&
        (openForm === NEW_SET ? (
          <SetForm
            label={`Seria ${sets.length + 1}`}
            initialWeight={defaults.weight}
            initialReps={defaults.reps}
            onSave={(values) => {
              closeForm(NEW_SET);
              onAdd(values);
            }}
            onCancel={() => {
              closeForm(NEW_SET);
            }}
          />
        ) : (
          <Button
            type="button"
            size="touch"
            variant="outline"
            autoFocus={returnFocus === NEW_SET}
            onClick={() => {
              setOpenForm(NEW_SET);
            }}
          >
            <Plus />
            Dodaj serię
          </Button>
        ))}
    </Card>
  );
}
