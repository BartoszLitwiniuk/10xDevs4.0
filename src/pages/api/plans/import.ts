import type { APIRoute } from "astro";
import { z } from "astro/zod";
import OpenAI from "openai";
import { OPENAI_API_KEY } from "astro:env/server";
import { createClient } from "@/lib/supabase";
import { MAX_INPUT_CHARS, PARSER_MODEL, parsePlanText, type ParseFailureCode } from "@/lib/services/plan-parser";
import { logImportFailure } from "@/lib/services/import-failures";
import { savePlan } from "@/lib/services/plans";
import type { ImportPlanResponse } from "@/types";

export const prerender = false;

const BodySchema = z.object({
  text: z.string().trim().min(1).max(MAX_INPUT_CHARS),
});

function apiError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

const PARSE_FAILURES: Record<ParseFailureCode, { status: number; message: string }> = {
  no_exercises_found: {
    status: 422,
    message:
      "Nie znaleziono żadnych ćwiczeń. Sprawdź, czy wklejony tekst to plan treningowy (jedna linia = jedno ćwiczenie).",
  },
  model_timeout: { status: 504, message: "Przetwarzanie planu trwało zbyt długo. Spróbuj ponownie." },
  model_refused: { status: 502, message: "Model odmówił przetworzenia planu." },
  invalid_output: { status: 502, message: "Nie udało się odczytać planu. Spróbuj ponownie." },
  model_error: { status: 502, message: "Błąd usługi przetwarzania planu. Spróbuj ponownie." },
};

export const POST: APIRoute = async (context) => {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch (_error) {
    return apiError(400, "validation_error", "Nieprawidłowe dane żądania.");
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "validation_error",
      `Wklej tekst planu (niepusty, maksymalnie ${MAX_INPUT_CHARS.toLocaleString("pl-PL")} znaków).`,
    );
  }
  const text = parsed.data.text;

  const supabase = createClient(context.request.headers, context.cookies);
  // Check the key before constructing the client: `new OpenAI()` throws when the key is missing.
  if (!supabase || !OPENAI_API_KEY) {
    return apiError(503, "import_unavailable", "Import planu jest chwilowo niedostępny. Spróbuj później.");
  }

  const result = await parsePlanText(new OpenAI({ apiKey: OPENAI_API_KEY }), text);
  if (!result.ok) {
    await logImportFailure(supabase, {
      code: result.code,
      model: PARSER_MODEL,
      durationMs: result.durationMs,
      inputChars: text.length,
    });
    const failure = PARSE_FAILURES[result.code];
    return apiError(failure.status, result.code, failure.message);
  }

  const saved = await savePlan(supabase, result.plan);
  if ("error" in saved) {
    console.error("create_plan failed", saved.error);
    await logImportFailure(supabase, {
      code: "save_failed",
      model: PARSER_MODEL,
      durationMs: result.durationMs,
      inputChars: text.length,
    });
    return apiError(500, "save_failed", "Nie udało się zapisać planu. Spróbuj ponownie.");
  }

  const response: ImportPlanResponse = { id: saved.id };
  return Response.json(response, { status: 201 });
};
