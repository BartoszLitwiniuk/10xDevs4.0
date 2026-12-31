import { useRef, useState } from "react";
import { CircleAlert, LoaderCircle, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useDeletePlan, type DeleteError } from "@/components/hooks/useDeletePlan";

interface DeletePlanButtonProps {
  planId: string;
  planName: string;
  /** Display-ready text formatted on the server, so hydration does not depend on the browser's time zone. */
  addedAt: string;
}

// API errors carry their own Polish message; these cover only errors raised in the browser.
const CLIENT_MESSAGES: Partial<Record<string, string>> = {
  network_error: "Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.",
};

const GENERIC_MESSAGE = "Nie udało się usunąć planu. Spróbuj ponownie.";

function errorMessage(error: DeleteError): string {
  return `${error.message ?? CLIENT_MESSAGES[error.code] ?? GENERIC_MESSAGE} (kod: ${error.code})`;
}

export function DeletePlanButton({ planId, planName, addedAt }: DeletePlanButtonProps) {
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const { status, error, submit, reset } = useDeletePlan(planId);

  const pending = status === "pending";

  function handleOpenChange(nextOpen: boolean) {
    // Also covers Esc: the dialog stays open until the server answers.
    if (pending) return;
    if (nextOpen) reset();
    setOpen(nextOpen);
  }

  function handleConfirm() {
    // Both buttons are about to be disabled; keep the focus inside the dialog.
    contentRef.current?.focus();
    void submit();
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="touch"
          aria-label={`Usuń plan ${planName}, dodano ${addedAt}`}
          className="text-muted-foreground w-12 px-0 has-[>svg]:px-0"
        >
          <Trash2 className="size-5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent ref={contentRef} aria-busy={pending}>
        <AlertDialogHeader>
          <AlertDialogTitle>Usunąć plan?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            Usuniesz plan {planName} (dodano {addedAt}) razem z całą historią treningów. Tej operacji nie można cofnąć.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-destructive flex items-center gap-2 text-sm">
            <CircleAlert className="size-5 shrink-0" />
            {errorMessage(error)}
          </p>
        )}
        {/* Always rendered, so that screen readers announce the change of its text. */}
        <p role="status" className="sr-only">
          {pending && "Usuwam plan…"}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel size="touch" disabled={pending}>
            Anuluj
          </AlertDialogCancel>
          {/* Not AlertDialogAction: it closes the dialog on click, before the server answers. */}
          <Button variant="destructive" size="touch" disabled={pending} onClick={handleConfirm}>
            {pending && <LoaderCircle className="animate-spin" />}
            Usuń plan
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
