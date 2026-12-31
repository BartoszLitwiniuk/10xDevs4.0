import { useState } from "react";
import { isApiError, readJson } from "@/lib/api-error";

export type DeleteStatus = "idle" | "pending" | "error";

/** Error shown by the delete dialog; `code`/`message` come from the API, or `code` is a client-side code and `message` is null. */
export interface DeleteError {
  code: string;
  message: string | null;
}

/** A weak signal must not lock the dialog; retrying is safe, because a delete that did go through answers 404. */
const TIMEOUT_MS = 15_000;

/** Deletes a plan with one request (no automatic retry) and reloads the plan list. */
export function useDeletePlan(planId: string) {
  const [status, setStatus] = useState<DeleteStatus>("idle");
  const [error, setError] = useState<DeleteError | null>(null);

  function reset() {
    setStatus("idle");
    setError(null);
  }

  async function submit() {
    setStatus("pending");
    setError(null);

    let response: Response;
    try {
      response = await fetch(`/api/plans/${encodeURIComponent(planId)}`, {
        method: "DELETE",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (_error) {
      setError({ code: "network_error", message: null });
      setStatus("error");
      return;
    }

    if (response.status === 401) {
      // Going back from the sign-in page may restore this page as it was: do not leave the dialog locked.
      reset();
      window.location.assign("/auth/signin");
      return;
    }

    const body = response.status === 204 ? null : await readJson(response);
    const apiError = isApiError(body) ? body.error : null;
    // A plan already deleted elsewhere (e.g. in another tab) is the result the user asked for.
    if (response.status === 204 || (response.status === 404 && apiError?.code === "plan_not_found")) {
      // Keep "pending" while the browser reloads the list.
      window.location.assign("/");
      return;
    }

    setError(
      apiError ? { code: apiError.code, message: apiError.message } : { code: "unexpected_response", message: null },
    );
    setStatus("error");
  }

  return { status, error, submit, reset };
}
