<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Plan Import (S-02)

- **Plan**: context/changes/plan-import/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-28
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 6 observations
- **Triage**: Fixed F2 (Fix A), F4, F5, F6, F8 · Accepted F1 (Fix A), F7 · Skipped F3

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Success criteria evidence (2026-12-28, HEAD dac9bba)

- `npx astro check`: 0 errors, 0 warnings, 0 hints
- `npm run lint`: 0 errors (4 `no-console` warnings: 1 pre-existing, 3 required by the plan's `console.error` contract)
- `npm run build`: pass
- `npx supabase db lint`: no results
- `BASE_URL=http://localhost:4321 npm run smoke`: 14/14 pass against local Supabase
- PR #8 CI on dac9bba: `ci` pass, `smoke` pass, Vercel preview deployed
- `npx supabase db reset` not re-run in this review (it wipes local data); the migration is applied by `supabase start` in the CI smoke job, which passed
- Manual rows 1.5–4.9: all `[x]`; evidence recorded during implementation (SQL impersonation, parse-check timings, curl/DB checks, user-confirmed preview run)

## Findings

### F1 — No per-user limit on paid imports

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/plans/import.ts:52
- **Detail**: Anyone with a Google account can sign up (open registration, public repo). Each valid POST is a paid gpt-6-luna call that can hold a function for up to 50 s, with no per-user limit. On Vercel Hobby an overage pauses the whole account (top risk in infrastructure.md). The plan scoped rate limiting out on purpose (plan.md:42), so this is a known, accepted gap rather than drift.
- **Fix A ⭐ Recommended**: Accept the risk for the MVP and set a monthly spend cap on the OpenAI project (dashboard, no code)
  - Strength: Bounds the money risk today at zero code cost; matches the plan's explicit non-goal.
  - Tradeoff: Does not bound Vercel function time; a determined abuser could still burn Hobby CPU allowance.
  - Confidence: HIGH — usage is a handful of friends, about one import per user every 6–8 weeks.
  - Blind spot: The OpenAI spend-cap options available on this account were not checked.
- **Fix B**: Add a per-user check before the model call (e.g. reject with 429 when the user has ≥ N `plans` + `import_failures` rows in the last hour)
  - Strength: Bounds both model cost and function time per account; uses existing tables, no new infra.
  - Tradeoff: Extends scope beyond the plan; needs a SELECT policy on `import_failures` or a security-definer count function.
  - Confidence: MED — simple, but the RLS change needs its own migration and db push.
  - Blind spot: Does not stop many throwaway Google accounts.
- **Decision**: ACCEPTED (Fix A) — risk accepted for the MVP; user sets a monthly spend cap on the OpenAI project (dashboard, no code)

### F2 — `create_plan` trusts its input shape when called directly

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261228120000_plan_import.sql:134-178
- **Detail**: Plan-shape rules (≥ 1 exercise per day, ≥ 1 day, name lengths, 10k chars) are enforced only in TypeScript. A signed-in user can call `/rest/v1/rpc/create_plan` (or insert into the tables) with the public key and their own session: `p_days = '[]'` creates a plan with no days; a day without `exercises` is stored empty; names and line counts are unbounded. RLS still confines the damage to the caller's own rows, so this is data integrity, not a cross-user leak. S-03…S-06 code that assumes "every day has exercises" could trip over such rows.
- **Fix A ⭐ Recommended**: Defer to S-06 (raw plan editing), which needs the same DB-side validation for edited structures; note it in that slice's plan
  - Strength: One validation design serving both import and raw edit; no extra migration/db push now.
  - Tradeoff: Malformed rows are possible until then (only via deliberate API calls by the owner).
  - Confidence: HIGH — the only writer today is the endpoint, which validates.
  - Blind spot: Readers added in S-03/S-04 must tolerate empty days in the meantime.
- **Fix B**: New migration now: in `create_plan` raise when `p_days` is empty or any day has no exercises; add `char_length` CHECKs on names
  - Strength: Closes the gap at the source immediately.
  - Tradeoff: Second migration + user-approved `db push` before merge; touches a function just shipped.
  - Confidence: HIGH — small plpgsql change.
  - Blind spot: Direct table inserts still bypass function checks unless CHECKs/triggers are added too.
- **Decision**: FIXED (Fix A) — deferred to S-06; note added to the S-06 block in context/foundation/roadmap.md

### F3 — Parser depends on an undocumented SDK internal with a caret range

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/plan-parser.ts:6,44-51; package.json:34
- **Detail**: `makeParseableTextFormat` from `openai/lib/parser` and `baseFormat.$parseRaw` are reachable via the package's `./lib/*` export but are not documented API. With `"openai": "^7.82.1"` a minor upgrade could break the build or turn every import into `invalid_output`; CI never calls the model, so only `parse-check` would notice.
- **Fix**: Pin `"openai": "7.82.1"` exactly and add a note to run `npm run parse-check` when upgrading it.
- **Decision**: SKIPPED

### F4 — Client duplicates server error messages, and they already differ

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/plans/ImportPlanForm.tsx:12-19 vs src/pages/api/plans/import.ts:21-27
- **Detail**: The form ignores `error.message` from the API and keeps its own Polish strings. Wording already differs (e.g. `validation_error`, `import_unavailable`), and `model_refused`, `invalid_output`, `save_failed` fall back to a generic message although the server sends a specific one. The lesson's `{ code, message }` shape exists so the client can branch on code and show message.
- **Fix**: Show the server `message` when present; keep the client map only for client-side codes (`network_error`, `unexpected_response`) and the generic fallback.
- **Decision**: FIXED — hook keeps the server `error.message`; form shows it first, client copy only for `network_error`; server `no_exercises_found`/`import_unavailable` messages take the richer wording (useImportPlan.ts, ImportPlanForm.tsx, import.ts)

### F5 — Unknown/foreign plan URL renders a blank 404 with no way back

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/plans/[id].astro:10; src/pages/plans/[id]/days/[dayId].astro:12
- **Detail**: Both pages return `new Response(null, { status: 404 })` and there is no `src/pages/404.astro`, so in production a user who follows a stale link sees an empty page. Status code and isolation are correct (verified in 4.8).
- **Fix**: Add a minimal `src/pages/404.astro` in `Layout` ("Nie znaleziono" + link to `/`) and render it via `Astro.rewrite("/404")` or rely on Astro's 404 route.
- **Decision**: FIXED — added src/pages/404.astro; Astro reroutes the pages' empty 404 responses to it (status stays 404, same text for missing and foreign plans). Verified locally for unknown plan, invalid uuid, unknown day, unknown path

### F6 — Empty-day headers are listed as cleaned text, not verbatim

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/lib/services/plan-parser.ts:145-152
- **Detail**: The agreed adaptation adds a header with zero exercises to `unrecognized_lines`, but it uses the model's cleaned `header` (emoji/decoration stripped), while FR-004 lists lines verbatim. Observed on lipiec2025: "D) Można zrobić…" came back split/cleaned. Nothing is lost, only reworded.
- **Fix**: In the system prompt, require that a header line followed by no exercises is returned verbatim in `unrecognized_lines` instead of as a day; re-run `npm run parse-check` on the real plans.
- **Decision**: FIXED — prompt rule: a header-like line with no exercises after it goes verbatim to unrecognized_lines (TS fallback kept). parse-check 4/4 ok (3.6–7.1 s); lipiec2025 line 27 now listed exactly as pasted, day/exercise structure unchanged

### F7 — Retried submit after a lost response creates a duplicate plan

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/plans/import.ts:64
- **Detail**: No idempotency key. If `create_plan` commits but the response is lost (e.g. weak gym Wi-Fi) and the user submits again, a second identical plan appears. Plan deletion (FR-007) arrives in S-05.
- **Fix**: Accept until S-05 delivers deletion; revisit if duplicates show up.
- **Decision**: ACCEPTED — risk accepted until S-05 delivers plan deletion; revisit if duplicate plans show up

### F8 — No generated database types; reads cast through `unknown`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/plans.ts:53,97
- **Detail**: The Supabase client is untyped, so `getPlanDay` uses `data as unknown as DayRow`; a renamed column would fail silently at runtime. Consistent with the existing untyped client, so not a pattern violation.
- **Fix**: In a later change, run `npx supabase gen types typescript --local > src/db.types.ts` and type `createServerClient<Database>`.
- **Decision**: FIXED — generated src/db.types.ts (`npm run db:types`), `createServerClient<Database>` + `TypedSupabaseClient`, casts and hand-written row types removed from plans.ts/import-failures.ts (savePlan maps to plain objects for `Json`); generated file ignored by ESLint/Prettier; CLAUDE.md migration convention mentions regenerating types. Verified: check/lint/build, smoke 14/14, list/plan/day pages render a seeded plan; savePlan via the endpoint not exercised (needs a paid model call)
