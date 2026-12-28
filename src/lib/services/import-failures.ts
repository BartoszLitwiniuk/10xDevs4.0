import type { TypedSupabaseClient } from "@/lib/supabase";

export interface ImportFailure {
  code: string;
  model: string;
  durationMs: number;
  inputChars: number;
}

/** Records a failed import for diagnosis (never the plan text). Best-effort: never throws. */
export async function logImportFailure(supabase: TypedSupabaseClient, failure: ImportFailure): Promise<void> {
  try {
    const { error } = await supabase.from("import_failures").insert({
      code: failure.code,
      model: failure.model,
      duration_ms: Math.round(failure.durationMs),
      input_chars: failure.inputChars,
    });
    if (error) {
      console.error("import_failures insert failed", error.code, error.message);
    }
  } catch (error) {
    console.error("import_failures insert threw", error instanceof Error ? error.message : error);
  }
}
