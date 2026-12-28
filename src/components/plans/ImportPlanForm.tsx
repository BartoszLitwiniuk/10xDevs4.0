import { useState, type SubmitEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ServerError } from "@/components/auth/ServerError";
import { useImportPlan, type ImportError } from "@/components/hooks/useImportPlan";
import { cn } from "@/lib/utils";

interface ImportPlanFormProps {
  maxChars: number;
}

const ERROR_MESSAGES: Record<string, string> = {
  validation_error: "Wklej tekst planu — pole nie może być puste ani za długie.",
  no_exercises_found:
    "Nie znaleziono żadnych ćwiczeń. Sprawdź, czy wklejony tekst to plan treningowy (jedna linia = jedno ćwiczenie).",
  model_timeout: "Przetwarzanie planu trwało zbyt długo. Spróbuj ponownie.",
  import_unavailable: "Import planu jest chwilowo niedostępny. Spróbuj później.",
  network_error: "Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.",
};

const GENERIC_MESSAGE = "Nie udało się zaimportować planu. Spróbuj ponownie.";

function errorMessage(error: ImportError): string {
  return `${ERROR_MESSAGES[error.code] ?? GENERIC_MESSAGE} (kod: ${error.code})`;
}

export function ImportPlanForm({ maxChars }: ImportPlanFormProps) {
  const [text, setText] = useState("");
  const { status, error, submit } = useImportPlan();

  const pending = status === "pending";
  const empty = text.trim() === "";
  const overLimit = text.length > maxChars;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (empty || overLimit || pending) return;
    void submit(text);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label htmlFor="plan-text" className="text-sm font-medium text-blue-100/80">
        Tekst planu od trenera
      </label>
      <textarea
        id="plan-text"
        name="text"
        autoFocus
        rows={12}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        readOnly={pending}
        placeholder={"A)\nWyciskanie sztangi na ławce płaskiej 15,12,10,8\nPrzysiad ze sztangą 4x15"}
        className="w-full resize-y rounded-lg border border-white/20 bg-white/5 p-3 text-base text-white placeholder:text-blue-100/40 focus:border-purple-400 focus:outline-none"
      />
      <p className={cn("text-right text-xs text-blue-100/60", overLimit && "font-medium text-red-300")}>
        {text.length.toLocaleString("pl-PL")} / {maxChars.toLocaleString("pl-PL")} znaków
      </p>

      {error && <ServerError message={errorMessage(error)} />}

      <Button
        type="submit"
        disabled={empty || overLimit || pending}
        className="min-h-12 w-full bg-purple-600 text-base text-white hover:bg-purple-500"
      >
        {pending && <LoaderCircle className="animate-spin" />}
        Importuj plan
      </Button>
      {pending && (
        <p role="status" className="text-center text-sm text-blue-100/80">
          Importuję plan… to może potrwać do minuty
        </p>
      )}
    </form>
  );
}
