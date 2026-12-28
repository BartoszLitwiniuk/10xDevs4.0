# Plan Import (S-02) Implementation Plan

## Overview

Roadmap slice S-02 (milestone M-1). A signed-in user pastes a coach's text plan; OpenAI `gpt-6-luna` turns it into a structured plan (days → exercises → target sets) plus a list of unrecognized lines; the plan is saved at once (no preview, per FR-003) and the user can open the plan, see its days and the unrecognized lines (FR-004), and open a day to see its exercises (FR-008). Import must finish in < 60 s (PRD NFR). This slice also introduces the app's first database tables, which S-03…S-06 build on.

## Current State Analysis

- **Database**: empty. No `supabase/migrations/`, no tables, no RLS (`context/foundation/roadmap.md` Baseline). Local Supabase runs via `npx supabase start`; CI `smoke` job starts local Supabase, which applies `supabase/migrations/` automatically (`.github/workflows/ci.yml:38-41`).
- **Auth/middleware**: deny-by-default allowlist; every new page redirects anonymous users to `/auth/signin`, every new `/api/*` route returns 401 JSON (`src/middleware.ts:6-13`, `src/middleware.ts:49-53`). `context.locals.user` is set on every request.
- **Supabase client**: cookie-based SSR client, returns `null` without config (`src/lib/supabase.ts:5-8`). Queries made with it run as the signed-in user, so RLS applies.
- **Pages**: `/` is a protected Polish start screen with e-mail and "Wyloguj" (`src/pages/index.astro`); styling uses the `bg-cosmic` card look and `Layout.astro`.
- **No LLM integration** and no API key. Vercel functions already allow 60 s (`astro.config.mjs:16`, `adapter: vercel({ maxDuration: 60 })`), region `fra1`, Supabase in Frankfurt (`context/deployment/deploy-plan.md`).
- **Env schema**: `astro:env/server` with optional secrets (`astro.config.mjs:17-24`).
- **zod**: not a direct dependency; `astro/zod` re-exports zod 4.6.7 (hoisted `node_modules/zod`). `openai` (7.82.1) peers on `zod ^3.25 || ^4.0`, so its `zodTextFormat` helper works with schemas built from `astro/zod`.
- **Lessons**: JSON API errors must be `{ error: { code, message } }` with snake_case `code` (`context/foundation/lessons.md`).
- **No test runner**; `npm run smoke` is the only automated test (`scripts/smoke.mjs`).

## Desired End State

- `/` lists the user's plans (named by date added, newest first) and has a "Dodaj plan" button.
- `/plans/new` has a textarea; submitting runs the import (button disabled, "może potrwać do minuty"), then navigates to the new plan.
- `/plans/[id]` shows the plan's days in order and, if any, a "Nierozpoznane linie" section with the lines verbatim.
- `/plans/[id]/days/[dayId]` lists the day's exercises in order with their target sets (e.g. `15 · 12 · 10 · 8`, `4 × ?` for sets without target reps) and the optional note.
- Failed imports show a Polish error with a code and leave a row in `import_failures`; nothing partial is saved.
- No user can read another user's plans, days, exercises or failure rows.
- Verified by: local migration reset + lint, `npm run lint`, `npx astro check`, `npm run build`, `npm run smoke`, the fixture script on real plans (< 60 s, plausible structure), and a manual end-to-end paste on a Vercel preview.

### Key Discoveries:

- New routes are protected automatically — no middleware change needed (`src/middleware.ts:6-17`).
- `createClient` returning `null` is the existing "service unavailable" pattern to mirror for a missing `OPENAI_API_KEY` (`src/lib/supabase.ts:5-8`, `src/pages/api/auth/google.ts:9-11`).
- 401 JSON shape already follows the lesson (`src/middleware.ts:50`); new endpoint errors use the same shape.
- OpenAI `gpt-6-luna` (cheapest tier, $0.10 / $0.50 per MTok) is a reasoning model with effort `none | low | medium | high | xhigh | max`. Structured output uses the Responses API: `client.responses.parse({ model, instructions, input, text: { format: zodTextFormat(schema, name) } })` with the result in `output_parsed`. A refusal arrives as an output content part `{ type: "refusal" }`; truncation or filtering shows as `status: "incomplete"` with `incomplete_details.reason` (`max_output_tokens` | `content_filter`) (developers.openai.com docs, read 2026-12-28). Provider switched from Claude Haiku 5.5 to OpenAI at the user's request during Phase 2 implementation.
- Node 26 strips TypeScript types natively, so a plain `.mjs` script can import the parser `.ts` module directly if that module uses only erasable syntax and package imports.

## What We're NOT Doing

- Preview/confirmation of the parsed plan before saving (PRD FR-003 kept as written).
- Plan renaming (FR-005, parked), plan deletion and list polish (S-05), raw JSON editing (S-06), set logging (S-03), hints/previous results (S-04).
- Storing the pasted plan text (neither on the plan nor in `import_failures`).
- Per-user rate limiting; SDK automatic retries (`maxRetries: 0`).
- Streaming progress UI (PRD: visible progress not required).
- Model fallbacks to other models, an eval suite, Vitest or any unit-test runner (testing strategy belongs to a later module).
- Treating day notes as data: non-exercise text (e.g. "Przerwy 90 s") is listed as unrecognized, not stored on the day.
- UPDATE/DELETE RLS policies on plan tables (added by S-05/S-06 when those operations exist).

## Implementation Approach

Bottom-up, each phase independently verifiable:

1. Schema first, so the save path (one transactional RPC) and RLS can be checked with SQL before any app code exists.
2. Parser as a pure service taking an `OpenAI` client and text, returning a discriminated result; measured on real plans by a manual script before it is wired to HTTP.
3. A thin JSON endpoint composing validation → availability → parse → save, with failure logging.
4. Server-rendered Astro pages for reading, one React island for the import form, then deploy configuration and docs.

Validation is layered: the model is constrained by structured output, then the result is re-validated and normalized in TypeScript (sets/reps bounds, empty days dropped, day-name fallback), then the RPC writes it atomically.

## Critical Implementation Details

**Parser module must stay Node-importable.** `src/lib/services/plan-parser.ts` is imported both by the Astro endpoint and by `scripts/parse-check.mjs` running under plain Node 26 type stripping. It must use only erasable TypeScript (no `enum`, no parameter properties, `import type` for type-only imports), no `@/` path aliases and no `astro:env` — the API key and client are passed in by the caller.

**Deploy ordering.** The migration must be applied to the hosted Supabase project before the code that calls `create_plan` reaches production; previews share the production database (`deploy-plan.md`), so apply it before the PR's preview is tested. `OPENAI_API_KEY` must be set in Vercel Production and Preview before testing the preview.

**Time budget.** The Vercel function is capped at 60 s. The model call gets a hard SDK timeout of 50 s (leaving room for auth, RPC and failure logging); on timeout the endpoint returns `model_timeout` rather than letting Vercel kill the function without a failure row.

## Phase 1: Data schema

### Overview

Create the plan tables, the failure log, RLS policies and the transactional `create_plan` function; add shared TypeScript types.

### Changes Required:

#### 1. Migration

**File**: `supabase/migrations/20261228120000_plan_import.sql`

**Intent**: Introduce the persistent shape of an imported plan and a place to record failed imports, isolated per user by RLS, with a single all-or-nothing insert path.

**Contract**:
- `plans`: `id uuid pk default gen_random_uuid()`, `user_id uuid not null default auth.uid() references auth.users on delete cascade`, `name text not null`, `unrecognized_lines text[] not null default '{}'`, `created_at timestamptz not null default now()`. Index on `(user_id, created_at desc)`.
- `plan_days`: `id uuid pk`, `plan_id uuid not null references plans on delete cascade`, `user_id uuid not null default auth.uid()`, `position int not null` (0-based), `name text not null`; `unique (plan_id, position)`.
- `plan_exercises`: `id uuid pk`, `day_id uuid not null references plan_days on delete cascade`, `user_id uuid not null default auth.uid()`, `position int not null`, `name text not null`, `target_sets jsonb not null` (array of `{ "reps": int | null }`, `check (jsonb_typeof(target_sets) = 'array' and jsonb_array_length(target_sets) between 1 and 20)`), `note text null`; `unique (day_id, position)`.
- `import_failures`: `id uuid pk`, `user_id uuid not null default auth.uid() references auth.users on delete cascade`, `code text not null`, `model text not null`, `duration_ms int not null`, `input_chars int not null`, `created_at timestamptz not null default now()`. No plan text.
- RLS enabled on all four tables. Policies for role `authenticated` only, using `(select auth.uid())`:
  - `plans`: SELECT own; INSERT with check own.
  - `plan_days`, `plan_exercises`: SELECT own; INSERT with check own **and** the parent row (plan / day) belongs to the same user.
  - `import_failures`: INSERT with check own only (no SELECT; read via the Supabase dashboard).
  - No policies for `anon`; no UPDATE/DELETE policies yet.
- `create_plan(p_days jsonb, p_unrecognized text[]) returns uuid`: `language plpgsql`, `security invoker` (RLS still applies), `set search_path = ''`. Inserts the plan with `name = to_char(now() at time zone 'Europe/Warsaw', 'DD.MM.YYYY')`, then each day (`position` = array index, `name`) and each exercise (`position`, `name`, `target_sets`, `note`), in one transaction; returns the plan id. `p_days` shape: `[{ "name": text, "exercises": [{ "name": text, "target_sets": [{ "reps": int|null }], "note": text|null }] }]`. `revoke execute ... from public, anon; grant execute ... to authenticated`.

#### 2. Shared types

**File**: `src/types.ts` (new)

**Intent**: One home for plan entities and DTOs used by the parser, services, endpoint and pages.

**Contract**: `TargetSet { reps: number | null }`; `ParsedExercise { name; target_sets: TargetSet[]; note: string | null }`; `ParsedDay { name: string; exercises: ParsedExercise[] }`; `ParsedPlan { days: ParsedDay[]; unrecognized_lines: string[] }`; read models `PlanSummary { id; name; created_at }`, `PlanDetail { id; name; unrecognized_lines; days: { id; name; position }[] }`, `PlanDayDetail { id; name; plan_id; plan_name; exercises: { id; name; position; target_sets; note }[] }`; `ImportPlanResponse { id: string }`; `ApiError { error: { code: string; message: string } }`.

### Success Criteria:

#### Automated Verification:

- Migration applies on a clean local database: `npx supabase db reset`
- Database lint reports no errors: `npx supabase db lint`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`

#### Manual Verification:

- In local Studio/psql, impersonating user A (`set role authenticated; set request.jwt.claims = '{"sub":"<A>"}'`), `select create_plan(...)` with a 2-day sample returns an id and creates 1 plan, 2 days and their exercises with the Warsaw-date name
- Impersonating user B, selects on `plans`, `plan_days`, `plan_exercises` return none of A's rows, and inserting a `plan_days` row pointing at A's plan is rejected
- A `create_plan` call with an invalid exercise (e.g. empty `target_sets`) fails and leaves no plan row behind
- As `anon`, `create_plan` cannot be executed and no table is readable

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: AI parser

### Overview

Add the OpenAI SDK and key, implement the parser service with `gpt-6-luna` structured output and TypeScript post-validation, and a manual script that measures it on real plans.

### Changes Required:

#### 1. Dependency and environment

**Files**: `package.json`, `astro.config.mjs`, `.env.example`

**Intent**: Make the OpenAI API available server-side with a key that is optional, like the Supabase vars, so the app still runs without it.

**Contract**: `npm install openai` (and `npm uninstall @anthropic-ai/sdk`, installed before the provider switch). `env.schema.OPENAI_API_KEY: envField.string({ context: "server", access: "secret", optional: true })`. `.env.example` gains `OPENAI_API_KEY=###` with a one-line comment.

#### 2. Parser service

**File**: `src/lib/services/plan-parser.ts` (new)

**Intent**: Turn pasted plan text into a validated `ParsedPlan` or a typed failure, so the endpoint and the script share exactly one implementation.

**Contract**:
- Exports `PARSER_MODEL = "gpt-6-luna"`, `PARSER_EFFORT` (start `"low"`; raise to `"medium"` only if the fixture run shows wrong sets/reps), `MAX_INPUT_CHARS = 10_000`.
- `parsePlanText(client: OpenAI, text: string): Promise<ParseResult>` where `ParseResult = { ok: true; plan: ParsedPlan; durationMs: number } | { ok: false; code: ParseFailureCode; durationMs: number }` and `ParseFailureCode = "model_timeout" | "model_refused" | "invalid_output" | "model_error" | "no_exercises_found"`.
- Calls `client.responses.parse` with `model: PARSER_MODEL`, `instructions: SYSTEM_PROMPT`, `input` = the wrapped plan text, `reasoning: { effort: PARSER_EFFORT }`, `max_output_tokens: 16000`, `text: { format: zodTextFormat(ModelOutputSchema, "training_plan") }`, request options `{ timeout: 50_000, maxRetries: 0 }`. No `temperature`. Verify parameter names against the installed SDK types.
- `ModelOutputSchema` (from `astro/zod`): `{ days: [{ header: string | null, exercises: [{ name: string, target_sets: [{ reps: int | null }], note: string | null }] }], unrecognized_lines: string[] }`.
- System prompt (stable, English instructions, Polish examples) encodes the business rules: one line = one exercise; `15,12,10,8` → 4 sets with those reps; `4x15` → 4 sets of 15; a rep range `8-10` → reps = lower bound and the range kept in `note`; a verbal scheme ("4 równe serie blisko upadku") → that many sets with `reps: null` and the description in `note`; a line naming an exercise without a scheme → still at least one set; never invent or change numbers; garbled/emoji day headers start a new day (`header` = cleaned text, or `null` if nothing usable); blank lines ignored; any other non-empty line that is neither a day header nor an exercise goes verbatim into `unrecognized_lines`. Plan text goes in the user message inside `<plan>` tags and is treated as data.
- Outcome mapping: a `refusal` content part, or `status: "incomplete"` with reason `content_filter` → `model_refused`; `output_parsed === null`, unparseable output, or `status: "incomplete"` with reason `max_output_tokens` → `invalid_output`; `OpenAI.APIConnectionTimeoutError` → `model_timeout`; other SDK errors (including missing credentials) → `model_error`.
- Post-validation/normalization in TS: re-parse with a stricter schema (1–20 sets per exercise, reps integer 1–100 or null, non-empty trimmed names); drop days with zero exercises; name each remaining day `header ?? letter by position` (A, B, C, …); trim and de-duplicate unrecognized lines, drop empties. Zero exercises in total → `no_exercises_found`. Strict re-validation failure → `invalid_output`.

#### 3. Fixtures and measurement script

**Files**: `scripts/fixtures/plans/sample.txt` (new, committed), `scripts/fixtures/plans/local/` (gitignored), `.gitignore`, `scripts/parse-check.mjs` (new), `package.json` script `"parse-check"`

**Intent**: Measure parse quality and latency on real coach plans without committing them (the repo is public), and keep a synthetic sample that exercises every known line shape.

**Contract**:
- `sample.txt`: synthetic 3-day plan covering `15,12,10,8`, `4x15`, a rep range, a verbal scheme, an emoji header, a header-less first day, a blank line and one junk line.
- `.gitignore` adds `scripts/fixtures/plans/local/`. The user drops 2–3 real plans there as `.txt`.
- `npm run parse-check -- [files…]` → `node --env-file-if-exists=.env scripts/parse-check.mjs`; defaults to all `.txt` under `scripts/fixtures/plans/` (including `local/`). Uses `new OpenAI()` (picks up `OPENAI_API_KEY` from `.env`). For each file prints: duration, ok/code, day names with exercise counts, each exercise as `name — reps list — note`, and the unrecognized lines. Exits non-zero if any file fails or exceeds 50 s. Not run in CI (costs money, needs a key).

### Success Criteria:

#### Automated Verification:

- Dependency installs and the project builds: `npm run build`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Script parses the synthetic sample successfully under 50 s: `npm run parse-check -- scripts/fixtures/plans/sample.txt`

#### Manual Verification:

- On 2–3 real coach plans in `scripts/fixtures/plans/local/`, every run finishes under 50 s and the printed structure matches the source: correct day split, every exercise present, set counts and reps unchanged, verbal schemes as `reps: null` + note
- Lines that are not exercises or headers (rest times, junk) appear in the unrecognized list, and no real exercise line does
- The chosen `PARSER_EFFORT` is recorded as a note in this Phase 2 block (raised to `medium` only if `low` produced errors)

> **Phase 2 result (2026-12-28):** `PARSER_EFFORT = "low"` kept with `gpt-6-luna`. Synthetic sample 5.7 s; real plans 4.0 s, 8.3 s, 9.0 s, all sets/reps unchanged. Adaptation agreed with the user: a day header with zero exercises is added to `unrecognized_lines` instead of being dropped (FR-004).

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Import endpoint

### Overview

Expose the import as `POST /api/plans/import`, composing validation, availability, parsing, the atomic save and failure logging.

### Changes Required:

#### 1. Plan and failure services

**Files**: `src/lib/services/plans.ts` (new), `src/lib/services/import-failures.ts` (new)

**Intent**: Keep Supabase calls out of the route and pages so S-03…S-06 reuse them.

**Contract**:
- `savePlan(supabase, plan: ParsedPlan): Promise<{ id: string } | { error: string }>` → `supabase.rpc("create_plan", { p_days, p_unrecognized })`.
- `listPlans(supabase): Promise<PlanSummary[]>` (newest first), `getPlan(supabase, id): Promise<PlanDetail | null>`, `getPlanDay(supabase, planId, dayId): Promise<PlanDayDetail | null>` (null when not found, not owned, or the day is not in that plan). Used in Phase 4.
- `logImportFailure(supabase, { code, model, durationMs, inputChars }): Promise<void>` — best-effort: never throws, `console.error` on insert failure.

#### 2. Endpoint

**File**: `src/pages/api/plans/import.ts` (new)

**Intent**: The single HTTP entry point for FR-003, returning typed JSON outcomes the form can branch on.

**Contract**: `export const prerender = false`; `POST` with JSON body `{ text: string }`. Order and responses (all errors as `{ error: { code, message } }`, Polish messages):
1. Body validated with `astro/zod`: trimmed `text` non-empty and ≤ `MAX_INPUT_CHARS` → else `400 validation_error`. Non-JSON body → `400 validation_error`.
2. Supabase client or `OPENAI_API_KEY` missing → `503 import_unavailable`.
3. `parsePlanText(new OpenAI({ apiKey }), text)`. Failure → `logImportFailure` then: `no_exercises_found` → `422`; `model_timeout` → `504`; `model_refused`, `invalid_output`, `model_error` → `502` with that code.
4. `savePlan` error → `logImportFailure({ code: "save_failed" … })` and `500 save_failed`.
5. Success → `201 { id }`.
Anonymous requests never reach the handler (middleware 401).

#### 3. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Cover the new route's deterministic paths in CI without a model call or an API key.

**Contract**: After the existing signed-in steps add: signed-in `POST /api/plans/import` with `{ "text": "   " }` → `400` (`validation_error`); signed-in `GET /plans/new` → `200`; anonymous `GET /plans/new` → `302 /auth/signin` (anonymous step placed with the other anonymous checks). The `request` helper gains a JSON body option. Update the header comment.

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Build passes: `npm run build`
- Smoke test passes against local server with local Supabase (no OpenAI key needed): `BASE_URL=http://localhost:4321 npm run smoke`

#### Manual Verification:

- Locally with a key, a signed-in `POST /api/plans/import` with `scripts/fixtures/plans/sample.txt` returns `201 { id }` and the rows exist in Studio with the expected days, exercises and unrecognized lines
- A POST with a shopping list returns `422 no_exercises_found`, saves no plan, and adds one `import_failures` row without plan text
- With `OPENAI_API_KEY` removed from `.env`, a valid POST returns `503 import_unavailable`
- A text over 10 000 characters returns `400 validation_error` without a model call

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: UI and deploy

### Overview

Add the plan list, import form, plan page and day page; configure production (migration, key); update docs.

### Changes Required:

#### 1. Start page with plan list

**File**: `src/pages/index.astro`

**Intent**: Make imported plans reachable again (US-01 "next time I open day A") with a minimal list; S-05 later adds deletion.

**Contract**: Header with "Bartbell", "Dodaj plan" link to `/plans/new`, list from `listPlans` (plan name linking to `/plans/[id]`, newest first), empty state "Nie masz jeszcze planu", sign-out kept. Mobile-first, existing `Layout`.

#### 2. Import form

**Files**: `src/pages/plans/new.astro` (new), `src/components/plans/ImportPlanForm.tsx` (new), `src/components/hooks/useImportPlan.ts` (new)

**Intent**: Paste and submit a plan with clear pending and error states, then land on the new plan.

**Contract**: Astro page renders the React island (`client:load`) inside `Layout` with a back link to `/`. Form: textarea (autofocus, placeholder with an example line), character counter against 10 000, submit "Importuj plan" disabled when empty, over limit or pending. While pending: "Importuję plan… to może potrwać do minuty". Hook POSTs JSON to `/api/plans/import` and returns `{ status, error }`; on `201` → `window.location.assign("/plans/" + id)`; on error show a Polish message per `code` (`validation_error`, `no_exercises_found` "Nie znaleziono żadnych ćwiczeń…", `model_timeout`, `import_unavailable`, others generic) plus the code; on 401 redirect to `/auth/signin`. No automatic retry. Text stays in the textarea after an error.

#### 3. Plan page

**File**: `src/pages/plans/[id].astro` (new)

**Intent**: FR-008 first level plus FR-004: show the plan's days and what the import could not read.

**Contract**: `getPlan`; `null` → 404 response. Shows plan name, days as large tap targets in `position` order linking to `/plans/[id]/days/[dayId]`, and when `unrecognized_lines` is non-empty a muted "Nierozpoznane linie (N)" section listing each line verbatim. Back link to `/`.

#### 4. Day page

**File**: `src/pages/plans/[id]/days/[dayId].astro` (new)

**Intent**: FR-008 second level: the exercise list S-03 will turn into a workout.

**Contract**: `getPlanDay`; `null` → 404. Shows day name, exercises in `position` order: name, target sets formatted as reps joined by ` · ` when all known (`15 · 12 · 10 · 8`), `N × ?` when all null, mixed values with `?` for null; note in muted text. Back link to `/plans/[id]`.

#### 5. Production configuration (manual gates, user runs)

**Intent**: Make preview and production able to import.

**Contract**:
- Apply the migration to the hosted Supabase project (user approval required): `! npx supabase link --project-ref <ref>` once, then `! npx supabase db push`.
- `! npx vercel@69 env add OPENAI_API_KEY production` and `… preview` (entered by the user, never shown in the conversation); agent verifies with `npx vercel@69 env ls` (names only).

#### 6. Docs

**Files**: `CLAUDE.md`, `AGENTS.md`, `README.md`, `context/deployment/deploy-plan.md`

**Intent**: Keep agents and humans aligned with the new env var, migration workflow and script.

**Contract**: Env section mentions `OPENAI_API_KEY` (optional; without it import returns 503); Commands list `npm run parse-check` (manual, costs money); migrations are applied to hosted Supabase with `npx supabase db push` after approval and before merging code that needs them. `deploy-plan.md` "Deployed state": env var rows add `OPENAI_API_KEY` (Production, Preview) and a line noting the first migration date.

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Build passes: `npm run build`
- Smoke test passes locally and in CI: `BASE_URL=http://localhost:4321 npm run smoke`
- Vercel lists `OPENAI_API_KEY` for Production and Preview: `npx vercel@69 env ls`

#### Manual Verification:

- On a phone-sized viewport on the PR's Vercel preview: sign in, "Dodaj plan", paste a real coach plan, land on the plan page within 60 s, see the days and the unrecognized lines, open a day and see every exercise with correct target sets
- Back on `/`, the new plan is listed by today's date and opens again
- A second Google account sees an empty list and gets 404 on the first account's plan and day URLs
- Pasting a non-plan text shows the "no exercises" error, keeps the text, and creates no plan

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None (no runner in the project; a testing strategy arrives in a later module). Parser behaviour is exercised by the fixture script instead.

### Integration Tests:

- `npm run smoke` (CI + local): anonymous redirect for `/plans/new`, signed-in `/plans/new` 200, import validation 400 — no model call.
- `npm run parse-check` (manual): real `gpt-6-luna` calls on the synthetic sample and on real plans; reports duration and structure.

### Manual Testing Steps:

1. Phase 1 SQL impersonation checks for RLS and `create_plan` atomicity.
2. Phase 2 fixture run on 2–3 real plans; compare output line by line with the source.
3. Phase 3 curl/Studio checks for 201, 422 + failure row, 503, 400.
4. Phase 4 end-to-end on a phone-sized preview with two accounts.

## Performance Considerations

- One model call per import, no retries; 50 s SDK timeout inside the 60 s function limit. `gpt-6-luna` at effort `low` is expected to answer a ~30-line plan in seconds; the fixture script is the measurement.
- Save is one RPC round-trip (fra1 → Frankfurt). Reads are one query per page (`plans` with days; `plan_days` with exercises).
- Cost: `gpt-6-luna` at $0.10 / $0.50 per MTok — a fraction of a grosz per import.

## Migration Notes

- First migration of the project; purely additive. Applied locally by `npx supabase db reset`/`start`, in CI by `supabase start`, on hosted Supabase by `npx supabase db push` (user-approved) before the code reaches preview testing or production.
- Rollback: `vercel rollback` does not revert the schema; the new tables are unused by older code, so leaving them in place is safe.

## References

- Roadmap item: `context/foundation/roadmap.md` (S-02)
- Requirements: `context/foundation/prd.md` (FR-003, FR-004, FR-008, NFR import < 60 s, Business Logic)
- Infra risks (log retention, Hobby overage, 60 s): `context/foundation/infrastructure.md`
- Lesson: `context/foundation/lessons.md` (JSON error shape)
- Patterns: `src/middleware.ts:6-53`, `src/lib/supabase.ts:5-23`, `src/pages/api/auth/google.ts:7-24`, `scripts/smoke.mjs`
- Previous change: `context/archive/2026-12-22-google-sign-in/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Data schema

#### Automated

- [x] 1.1 Migration applies on a clean local database: `npx supabase db reset` — c0634bd
- [x] 1.2 Database lint reports no errors: `npx supabase db lint` — c0634bd
- [x] 1.3 Type checking passes: `npx astro check` — c0634bd
- [x] 1.4 Linting passes: `npm run lint` — c0634bd

#### Manual

- [x] 1.5 User A's `create_plan` creates the plan, days and exercises with the Warsaw-date name — c0634bd
- [x] 1.6 User B cannot read A's rows or insert a day into A's plan — c0634bd
- [x] 1.7 Invalid `create_plan` input leaves no partial plan — c0634bd
- [x] 1.8 `anon` cannot execute `create_plan` or read any table — c0634bd

### Phase 2: AI parser

#### Automated

- [x] 2.1 Dependency installs and the project builds: `npm run build` — 602ff2b
- [x] 2.2 Type checking passes: `npx astro check` — 602ff2b
- [x] 2.3 Linting passes: `npm run lint` — 602ff2b
- [x] 2.4 Script parses the synthetic sample successfully under 50 s: `npm run parse-check -- scripts/fixtures/plans/sample.txt` — 602ff2b

#### Manual

- [x] 2.5 Real coach plans parse under 50 s with structure matching the source — 602ff2b
- [x] 2.6 Unrecognized list holds only non-exercise, non-header lines — 602ff2b
- [x] 2.7 Chosen parser effort recorded in the Phase 2 block — 602ff2b

### Phase 3: Import endpoint

#### Automated

- [x] 3.1 Type checking passes: `npx astro check` — 9436769
- [x] 3.2 Linting passes: `npm run lint` — 9436769
- [x] 3.3 Build passes: `npm run build` — 9436769
- [x] 3.4 Smoke test passes against local server with local Supabase: `npm run smoke` — 9436769

#### Manual

- [x] 3.5 Sample import returns 201 and rows match in Studio — 9436769
- [x] 3.6 Non-plan text returns 422, saves nothing, logs one failure row without text — 9436769
- [x] 3.7 Missing OpenAI key returns 503 import_unavailable — 9436769
- [x] 3.8 Text over 10 000 characters returns 400 without a model call — 9436769

### Phase 4: UI and deploy

#### Automated

- [x] 4.1 Type checking passes: `npx astro check` — b2e2fcc
- [x] 4.2 Linting passes: `npm run lint` — b2e2fcc
- [x] 4.3 Build passes: `npm run build` — b2e2fcc
- [x] 4.4 Smoke test passes locally and in CI: `npm run smoke` — b2e2fcc
- [x] 4.5 Vercel lists `OPENAI_API_KEY` for Production and Preview — b2e2fcc

#### Manual

- [x] 4.6 Phone-sized preview: paste real plan, see days, unrecognized lines and exercises within 60 s — b2e2fcc
- [x] 4.7 New plan is listed on `/` by today's date and reopens — b2e2fcc
- [x] 4.8 Second account sees no plans and gets 404 on the first account's URLs — b2e2fcc
- [x] 4.9 Non-plan paste shows the no-exercises error, keeps the text, creates no plan — b2e2fcc
