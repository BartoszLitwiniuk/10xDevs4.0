# Plan Import (S-02) — Plan Brief

> Full plan: `context/changes/plan-import/plan.md`

## What & Why

Roadmap slice S-02 (milestone M-1), covering FR-003, FR-004 and FR-008. A user pastes a coach's loose-text plan and immediately gets a clickable plan: days → exercises → target sets, plus an explicit list of lines that could not be read. This tests the product's riskiest assumption first: that loose text can be turned into a trustworthy structure in under 60 s. S-03…S-06 all build on its tables.

## Starting Point

The app has Google sign-in, a deny-by-default middleware and a Polish start screen. The database is empty: no migrations, tables or RLS yet. There is no LLM integration or key. Vercel functions already allow 60 s in `fra1`, next to Supabase in Frankfurt.

## Desired End State

`/` lists the user's plans by date added, and "Dodaj plan" opens a paste form. Submitting runs one OpenAI `gpt-6-luna` call and saves the plan atomically, then lands on the plan page. That page shows the days and an "unrecognized lines" section. A day page lists exercises with target sets such as `15 · 12 · 10 · 8` or `4 × ?`. Failed imports show a coded Polish error and leave a row in `import_failures`. Users never see each other's data.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Model | OpenAI `gpt-6-luna` (Responses API structured output), effort `low` (raise to `medium` only if fixtures show errors); switched from Claude Haiku 5.5 during Phase 2 at the user's request | User's choice: fastest and cheapest; the fixture run on real plans guards the quality risk. |
| Data model | Normalized `plans` → `plan_days` → `plan_exercises` | S-03 sets get a stable foreign key; FR-010 becomes a plain join. |
| Target sets | `target_sets: [{ reps: int \| null }]` + optional `note` | S-04 reads "set 2 → 12" directly; verbal schemes become `reps: null` + note; a rep range uses its lower bound and keeps the range in the note. |
| Unrecognized lines | Stored on the plan (`text[]`), shown on the plan page | They survive a refresh and stay available for S-06 fixes. |
| What counts as unrecognized | Non-empty lines that became neither a day header nor an exercise | The list shows exactly what the plan lost; blank lines and headers are excluded. |
| Day names | Cleaned header text, else A/B/C… by position | Keeps the coach's wording and never leaves a name empty. |
| Atomic save | `create_plan(jsonb)` RPC, `security invoker` | All-or-nothing in one round-trip, with RLS still enforced. |
| Failure trace | `import_failures` table (code, model, duration, input length, no text), insert-own RLS | Outlives Vercel's 1 h logs without storing user content. |
| Empty result | 422 `no_exercises_found`, nothing saved | Avoids useless empty plans. |
| Limits | ≤ 10 000 chars, SDK `maxRetries: 0`, 50 s timeout, button disabled while pending | One click = one model call; protects the Hobby allowance and the 60 s cap. |
| Navigation | Minimal plan list on `/` | US-01 needs to reopen a plan; S-05 adds delete and confirmation. |
| Verification | Synthetic + real-plan fixtures and a manual `parse-check` script; smoke covers the deterministic paths | Measures real quality and latency without a test runner; real plans stay gitignored (public repo). |

## Scope

**In scope:**
- Migration: 4 tables, RLS, `create_plan`.
- Parser service with `gpt-6-luna`.
- Fixture script.
- `POST /api/plans/import`.
- Pages: `/`, `/plans/new`, `/plans/[id]` and the day page.
- Smoke additions.
- Production setup: Vercel key and `supabase db push`.
- Docs.

**Out of scope:**
- Preview before save.
- Renaming (FR-005), delete (S-05), raw JSON edit (S-06), set logging (S-03) and hints (S-04).
- Storing plan text.
- Rate limiting, retries and model fallbacks.
- Progress UI.
- A unit-test runner.
- Day notes.

## Architecture / Approach

The import flows as follows:

```
textarea (React island) ─POST JSON→ /api/plans/import
  → zod validate (≤10k) → key/Supabase present? (503)
  → plan-parser.ts: gpt-6-luna responses.parse + zodTextFormat → TS re-validate/normalize
  → plans.ts savePlan → rpc create_plan (one transaction, RLS)
  → 201 {id} → /plans/[id]
failures → import-failures.ts (best-effort row) → coded JSON error
```

The parser takes the `OpenAI` client as a parameter and uses only erasable TypeScript, so `scripts/parse-check.mjs` can import it under plain Node 26.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Data schema | Tables, RLS, `create_plan`, `src/types.ts` | RLS gaps on child tables (parent-ownership check) |
| 2. AI parser | SDK + key, parser service, fixtures and the `parse-check` script | The model silently altering sets/reps; latency on real plans |
| 3. Import endpoint | `POST /api/plans/import`, services, failure logging, smoke steps | Error mapping and timeouts inside 60 s |
| 4. UI and deploy | List, form, plan and day pages; Vercel key; hosted migration; docs | Migration must reach hosted Supabase before the preview is tested |

**Prerequisites:**
- An OpenAI API key.
- 2–3 real coach plans as text.
- Docker for local Supabase.
- Approval to run `supabase db push` on the hosted project.

**Estimated effort:** ~3–4 sessions across 4 phases.

## Open Risks & Assumptions

- `gpt-6-luna` (the cheapest tier) may misread unusual lines more often than larger models, and there is no preview before saving. Mitigations: the real-plan fixture run, effort raised to `medium` if needed, and S-06 for fixes. Switching the model is a one-constant change.
- Two plans imported on the same day get the same name (date added, per PRD). They are distinguished only by order in the list until FR-005.
- Preview and production share one Supabase database, so preview imports create real rows.

## Success Criteria (Summary)

- A real coach plan pasted on a phone becomes a navigable plan (days → exercises with unchanged sets and reps) in under 60 s.
- Every line the import could not use is listed on the plan page.
- No partial plans and no cross-user visibility; every failed import leaves a coded trace.
