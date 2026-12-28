// Manual parse check: runs the plan parser on fixture plans and prints the result and latency.
// Costs money and needs an OpenAI API key (OPENAI_API_KEY in .env); not run in CI.
// Usage: npm run parse-check -- [files...]   (default: every .txt under scripts/fixtures/plans/, including local/)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import OpenAI from "openai";
import { parsePlanText, PARSER_EFFORT, PARSER_MODEL } from "../src/lib/services/plan-parser.ts";

const BUDGET_MS = 50_000;
const FIXTURES_DIR = path.join(import.meta.dirname, "fixtures", "plans");

async function defaultFiles() {
  const entries = await readdir(FIXTURES_DIR, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".txt"))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
}

const files = process.argv.length > 2 ? process.argv.slice(2) : await defaultFiles();
if (files.length === 0) {
  console.error(`No .txt plans found in ${FIXTURES_DIR}`);
  process.exit(1);
}

let client;
try {
  client = new OpenAI();
} catch (error) {
  console.error(`Cannot create the OpenAI client: ${error instanceof Error ? error.message : String(error)}`);
  console.error("Set OPENAI_API_KEY in .env.");
  process.exit(1);
}

console.log(`model ${PARSER_MODEL}, effort ${PARSER_EFFORT}\n`);
let failed = 0;

for (const file of files) {
  const text = await readFile(file, "utf8");
  const result = await parsePlanText(client, text);
  const slow = result.durationMs > BUDGET_MS;
  console.log(`=== ${path.relative(process.cwd(), file)}`);
  console.log(
    `${(result.durationMs / 1000).toFixed(1)} s — ${result.ok ? "ok" : result.code}${slow ? " — OVER 50 s" : ""}`,
  );
  if (!result.ok || slow) failed++;
  if (!result.ok && result.code === "model_error" && !process.env.OPENAI_API_KEY) {
    console.log("  hint: OPENAI_API_KEY is not set; add it to .env.");
  }
  if (result.ok) {
    for (const day of result.plan.days) {
      console.log(`\n  ${day.name} (${day.exercises.length} exercises)`);
      for (const exercise of day.exercises) {
        const reps = exercise.target_sets.map((set) => set.reps ?? "?").join(",");
        console.log(`    ${exercise.name} — ${reps} — ${exercise.note ?? ""}`);
      }
    }
    console.log(`\n  unrecognized lines (${result.plan.unrecognized_lines.length}):`);
    for (const line of result.plan.unrecognized_lines) console.log(`    ${line}`);
  }
  console.log("");
}

console.log(`${files.length - failed}/${files.length} plans ok`);
process.exit(failed > 0 ? 1 : 0);
