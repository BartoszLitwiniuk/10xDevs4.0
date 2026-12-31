import { useState } from "react";
import { isApiError, readJson } from "@/lib/api-error";
import type { ImportPlanResponse } from "@/types";

export type ImportStatus = "idle" | "pending" | "error";

/** Error shown by the import form; `code`/`message` come from the API, or `code` is a client-side code and `message` is null. */
export interface ImportError {
  code: string;
  message: string | null;
  status: number | null;
}

function isImportResponse(value: unknown): value is ImportPlanResponse {
  return typeof value === "object" && value !== null && typeof (value as { id?: unknown }).id === "string";
}

/** Posts pasted plan text to the import endpoint once (no automatic retry) and navigates to the new plan. */
export function useImportPlan() {
  const [status, setStatus] = useState<ImportStatus>("idle");
  const [error, setError] = useState<ImportError | null>(null);

  async function submit(text: string) {
    setStatus("pending");
    setError(null);

    let response: Response;
    try {
      response = await fetch("/api/plans/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
    } catch (_error) {
      setError({ code: "network_error", message: null, status: null });
      setStatus("error");
      return;
    }

    if (response.status === 401) {
      window.location.assign("/auth/signin");
      return;
    }

    const body = await readJson(response);
    if (response.status === 201 && isImportResponse(body)) {
      // Keep "pending" while the browser navigates to the new plan.
      window.location.assign(`/plans/${body.id}`);
      return;
    }

    setError(
      isApiError(body)
        ? { code: body.error.code, message: body.error.message, status: response.status }
        : { code: "unexpected_response", message: null, status: response.status },
    );
    setStatus("error");
  }

  return { status, error, submit };
}
