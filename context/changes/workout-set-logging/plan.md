# Workout Set Logging (S-03) Implementation Plan

## Overview

Roadmap slice S-03, the north star of milestone M-1. The read-only day page becomes a workout: the user starts a workout, adds, edits and deletes sets (weight + reps) that are saved immediately, and closes one execution with "Zakończ trening". Sets of the last finished workout stay editable from the same page (FR-012). Suggestions and the greyed previous result are S-04.

**Start condition:** Phase 1 of S-05 (`plan-list-and-delete`: migration, API, smoke) is committed on `feature/S05-plan-list-and-delete`, and this branch is rebased on that branch. S-05 does not have to be merged to `main` first. No phase starts earlier.

## Current State Analysis

- **Data**: `plans` → `plan_days` → `plan_exercises` with `on delete cascade`, denormalised `user_id`, RLS and grants for SELECT/INSERT only (`supabase/migrations/20261228120000_plan_import.sql`). No workout tables.
- **Day page**: `src/pages/plans/[id]/days/[dayId].astro` renders exercises and target sets from `getPlanDay`; it still uses palette literals (`text-blue-100/80`, `bg-white/10`) and is not on `tokenOnlyFiles` in `eslint.config.js`.
- **API pattern**: `src/pages/api/plans/import.ts` validates with zod from `astro/zod` and returns errors as `{ error: { code, message } }`. S-05 Phase 1 moves `apiError`, `isApiError` and `readJson` to `src/lib/api-error.ts`, which is safe to import in the browser. Middleware answers anonymous `/api/*` with 401 JSON.
- **Client pattern**: `src/components/hooks/useImportPlan.ts`; on 401 it navigates to `/auth/signin`.
- **UI kit**: `Button` has `size="touch"` (48px), and `Card` exists. There is no `Input`.
- **Tests**: only `scripts/smoke.mjs`. S-05 Phase 1 adds a helper that creates a plan through `create_plan` without OpenAI and returns the plan, day and exercise ids in `position` order, with exercises grouped by day.
- **S-05 interfaces** (from its plan): migration `20261231120000_plan_delete.sql`, `DELETE /api/plans/[id]` (204; 404 `plan_not_found`), `src/lib/api-error.ts`, and the smoke helper. On 2026-12-31 its Phase 1 is planned but not committed yet.

## Desired End State

- A day page without workouts shows the exercises and "Rozpocznij trening". Starting creates the workout in the database.
- During a workout every exercise has "Dodaj serię". Set 1 starts with an empty weight. Later sets start with the weight of the previous set in this workout. Reps start with the plan target for that set number, and are empty when the target is `?` or the set exceeds the plan.
- Each add, edit and delete is sent immediately. A failed save stays visible as "Niezapisana" with "Ponów", and repeating it never creates a duplicate.
- "Zakończ trening" closes the workout. The day page then shows the last finished workout with editable sets and "Rozpocznij nowy trening".
- An unfinished workout that started on another calendar day (Europe/Warsaw) asks: "Kontynuuj" or "Zakończ tamten i zacznij nowy".
- Deleting a plan removes its workouts and sets. A set save after that returns 404 `{ error: { code, message } }`, and the screen says the plan may have been deleted.
- No user can read or change another user's workouts or sets.

### Key Discoveries:

- An INSERT whose parent was deleted fails the RLS `with check` (Postgres `42501`) before the foreign key is checked; `23503` appears only in a race. Both must map to 404, otherwise the S-05 contract returns 500.
- Foreign key cascades bypass RLS and grants, so S-05's plan delete needs no policy or grant on the workout tables.
- The local Supabase database is shared by the worktrees. `supabase migration up` fails in a worktree that lacks an already applied version, which is why the start waits for S-05 Phase 1. After S-03 applies its migration, the S-05 worktree cannot run `migration up` for a further migration without coordination.
- PostgREST upsert writes every payload column, so it would need UPDATE rights on `workout_id`/`exercise_id`. Insert, then update on `23505`, keeps the grants narrow.
- `create_plan` can store a day without exercises when it is called directly (plan-import impl-review F2), so the workout screen must tolerate an empty exercise list.

## What We're NOT Doing

- Weight/reps suggestions, the greyed previous result, and any choice of which workout counts as "previous" (S-04). Prefilling from the same workout and the plan target is only a default value.
- History view or list of workouts: only the last finished workout of a day is reachable, and older ones cannot be edited.
- Adding sets to a finished workout, or reopening one.
- Removing empty workouts: a workout whose last set was deleted stays, and can be finished with no sets. S-04 must decide how to treat empty workouts.
- Offline mode, a localStorage copy of unsaved sets, or automatic retries. Closing the tab loses an unsaved set; the page warns first.
- Automatic closing of old workouts.
- Changes to `plans.ts` logic, plan deletion (S-05), or plan editing (S-06).
- A unit or e2e test runner.

## Implementation Approach

The database holds the invariants: ownership, a set's exercise belonging to the workout's day, one unfinished workout per day, and immutable parent references. `src/lib/services/workouts.ts` turns database outcomes into typed results, and thin routes turn those into HTTP. The day page loads its state on the server and passes it to one React island, which owns the save state of each set. Set ids come from the browser, which makes retries safe.

## Critical Implementation Details

**State sequencing** — A first save may have been committed although its response was lost, and the user may then edit the set before retrying. The retry must overwrite the stored weight and reps, not just report "already exists". For the same reason, discarding an unsaved set still sends DELETE and treats 404 `set_not_found` as success.

**Timing & lifecycle** — Browsers can restore an old server-rendered page on Back, hiding sets saved since. The day page must send `Cache-Control: private, no-store`.

**User experience spec** — A 401 during a workout must not navigate away, because that would drop unsaved sets. Show a link that opens `/auth/signin` in a new tab and keep "Ponów" available.

**Shared database** — Never run `supabase db reset` without the user's explicit approval. Apply the migration with `npx supabase migration up`.

## Phase 1: Data schema

### Overview

Add `workouts` and `workout_sets` with RLS, narrow grants and cascades, then regenerate the types.

### Changes Required:

#### 1. Precondition check

**File**: none (git and migration state)

**Intent**: Confirm the agreed order with S-05 before touching the shared database.

**Contract**: S-05 Phase 1 is committed on `feature/S05-plan-list-and-delete`, and that branch is an ancestor of this one (`git merge-base --is-ancestor feature/S05-plan-list-and-delete HEAD`). `supabase/migrations/20261231120000_plan_delete.sql` and `src/lib/api-error.ts` exist here, and `npx supabase migration list --local` shows `20261231120000` as applied. If any of this is missing, stop and tell the user. If S-05 commits more changes later, rebase on it again.

#### 2. Migration

**File**: `supabase/migrations/<YYYYMMDDHHmmss>_workout_set_logging.sql` (new)

**Intent**: Store workout executions and their sets, isolated per user and removed together with the plan.

**Contract**: The timestamp is later than `20261231120000` (S-05) and every other migration on `main`.
- `workouts`: `id uuid pk default gen_random_uuid()`, `day_id uuid not null references plan_days on delete cascade`, `user_id uuid not null default auth.uid()`, `started_at timestamptz not null default now()`, `finished_at timestamptz null`. Partial unique index on `(day_id) where finished_at is null`; index on `(day_id, finished_at desc)`.
- `workout_sets`: `id uuid pk default gen_random_uuid()` (normally supplied by the client), `workout_id uuid not null references workouts on delete cascade`, `exercise_id uuid not null references plan_exercises on delete cascade`, `user_id uuid not null default auth.uid()`, `position int not null check (position >= 0)`, `weight_kg numeric(5,2) not null check (weight_kg >= 0)`, `reps int not null check (reps between 1 and 999)`, `created_at timestamptz not null default now()`. Indexes on `workout_id` and `exercise_id`. No unique constraint on `position`: two tabs may pick the same value, and the read order `position, created_at, id` settles it.
- Grants: `revoke all` from `anon, authenticated`, then for `authenticated`: `workouts` SELECT, INSERT, UPDATE (`finished_at`); `workout_sets` SELECT, INSERT, UPDATE (`weight_kg`, `reps`), DELETE. No DELETE on `workouts`.
- RLS on both tables, one policy per operation, `to authenticated`, using `(select auth.uid())`. SELECT/UPDATE/DELETE: own rows (UPDATE with both `using` and `with check`). INSERT on `workouts`: own row and own `plan_days` parent. INSERT on `workout_sets`: own row, own workout with `finished_at is null`, and an own exercise whose `day_id` equals the workout's `day_id`. Editing and deleting sets is allowed after finishing.

#### 3. Generated and shared types

**Files**: `src/db.types.ts`, `src/types.ts`

**Intent**: Give the service, routes and island one set of types.

**Contract**: Run `npm run db:types`. Add `WorkoutSet { id; exercise_id; position; weight_kg: number; reps: number }`, `Workout { id; day_id; started_at; finished_at: string | null; sets: WorkoutSet[] }`, and request types for starting a workout, creating a set and updating a set.

### Success Criteria:

#### Automated Verification:

- S-03 migration timestamp is the latest in `supabase/migrations/` and `20261231120000_plan_delete.sql` is present
- Migration applies without a reset: `npx supabase migration up`
- Database lint reports no errors: `npx supabase db lint`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`

#### Manual Verification:

- In SQL as user A: a set for an exercise of another day, a set in a finished workout, and a second unfinished workout for the same day are all rejected
- In SQL as user B: A's workouts and sets are not visible, and updating or deleting them affects 0 rows
- In SQL as user A: updating `workout_id`, `exercise_id` or `user_id` is denied, while updating `weight_kg` in a finished workout works
- Deleting a plan removes its workouts and sets

**Implementation Note**: Run the SQL checks in a transaction that is rolled back, because the database is shared. After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 2: Service, API and smoke

### Overview

Expose starting, finishing and set changes as JSON endpoints with idempotent retries and the 404 contract, covered by smoke.

### Changes Required:

#### 1. Workout service

**File**: `src/lib/services/workouts.ts` (new)

**Intent**: Hold all workout logic and the mapping from database errors to domain outcomes. `plans.ts` stays unchanged.

**Contract**: Every function takes `TypedSupabaseClient`. Expected outcomes are discriminated results `{ ok: true, … } | { ok: false, code }`; unexpected database errors are thrown and logged by the route.
- `getDayWorkout(supabase, dayId): Promise<Workout | null>`: the unfinished workout if there is one, otherwise the one with the latest `finished_at`. Sets ordered by `position, created_at, id`.
- `startWorkout(supabase, dayId)`: inserts. On `23505` it returns the existing unfinished workout with `created: false`. `42501`/`23503` → `day_not_found`.
- `finishWorkout(supabase, workoutId)`: sets `finished_at` only when it is null. An already finished workout is a success with its original time. Missing → `workout_not_found`. Works with zero sets.
- `createSet(supabase, workoutId, input)`: inserts with the client id. On `23505` it updates `weight_kg` and `reps` where id, workout and exercise all match (`created: false`); 0 rows → `set_not_found`. On `42501`/`23503` it checks the workout: visible and finished → `workout_finished`, otherwise `workout_not_found`.
- `updateSet(supabase, setId, input)` and `deleteSet(supabase, setId)`: 0 rows → `set_not_found`.
- `startedOnAnotherDay(startedAt: string, now: Date): boolean`: compares calendar dates in `Europe/Warsaw`.

#### 2. Endpoints

**Files**: `src/pages/api/workouts/index.ts`, `src/pages/api/workouts/[id]/finish.ts`, `src/pages/api/workouts/[id]/sets.ts`, `src/pages/api/workout-sets/[id].ts` (all new)

**Intent**: Thin HTTP layer: validate, call the service, map the result.

**Contract**: Each exports `prerender = false`; errors are built with `apiError` from S-05's `src/lib/api-error.ts`; Polish messages; every id is validated as a uuid.

| Route | Body | Success | Domain errors |
| --- | --- | --- | --- |
| `POST /api/workouts` | `{ day_id }` | 201 new / 200 existing, `Workout` | 404 `day_not_found` |
| `POST /api/workouts/[id]/finish` | none | 200 `{ finished_at }` | 404 `workout_not_found` |
| `POST /api/workouts/[id]/sets` | `{ id, exercise_id, position, weight_kg, reps }` | 201 new / 200 repeated, `WorkoutSet` | 404 `workout_not_found`, 404 `set_not_found`, 409 `workout_finished` |
| `PATCH /api/workout-sets/[id]` | `{ weight_kg, reps }` | 200 `WorkoutSet` | 404 `set_not_found` |
| `DELETE /api/workout-sets/[id]` | none | 204 | 404 `set_not_found` |

All routes: 400 `validation_error`, 503 `service_unavailable` when `createClient` returns `null`, 500 `save_failed` for unexpected errors with `console.error`. `weight_kg` is a number from 0 to 999.99 with at most 2 decimals, `reps` an integer from 1 to 999, `position` a non-negative integer. The `workout_not_found` message says the plan may have been deleted.

#### 3. Smoke

**File**: `scripts/smoke.mjs`

**Intent**: Prove the write path, idempotency, the S-05 contract and user isolation in CI.

**Contract**: Uses S-05's test-plan helper, which returns the plan, day and exercise ids. The `request` helper must return the JSON body and accept PATCH/DELETE; extend it only where S-05 has not already done so. Steps:
1. Day page renders; start → 201; start again → 200 with the same id.
2. Save a set → 201; repeat the same id with a different weight → 200 with the new weight, and still one set.
3. Weight `-1` → 400 `validation_error`; PATCH → 200.
4. Finish → 200; adding a set → 409 `workout_finished`; PATCH after finishing → 200.
5. DELETE → 204; DELETE again → 404 `set_not_found`.
6. Start a new workout, delete the plan with `DELETE /api/plans/[id]` → 204, save a set → 404 `workout_not_found`.
7. A second account gets 404 for PATCH on the first account's set and for starting a workout on its day (run while that plan still exists).

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Build passes: `npm run build`
- Smoke passes against local Supabase, including the new steps: `BASE_URL=http://localhost:4321 npm run smoke`
- `src/lib/services/plans.ts` has no changes from this branch: `git diff feature/S05-plan-list-and-delete -- src/lib/services/plans.ts` is empty (after the S-05 merge, compare with `origin/main` instead)

#### Manual Verification:

- After a plan is deleted, saving a set returns 404 with a body of exactly `{ "error": { "code", "message" } }` and a message a user can understand

**Implementation Note**: After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 3: Workout screen

### Overview

Turn the day page into the workout screen, using design tokens and 48px touch controls.

### Changes Required:

#### 1. Input component and shared helpers

**Files**: `src/components/ui/input.tsx` (new), `src/lib/workout-format.ts` (new)

**Intent**: Provide the missing form control and keep parsing and formatting out of components.

**Contract**:
- `npx shadcn@latest add input`, then fix the `cn` import and remove the `cn` package if the CLI added it.
- `workout-format.ts`: `formatTargetSets` moved from the day page; `parseWeight(text)` accepts a comma or a dot and applies the API limits; `parseReps(text)`; `formatSet` gives `22,5 kg × 10`, and `bez obciążenia × 10` for weight 0; `nextSetDefaults(targetSets, sets)` returns the initial weight and reps.

#### 2. Workout hook

**File**: `src/components/hooks/useWorkout.ts` (new)

**Intent**: Own the workout state and the save state of every set.

**Contract**: Initialised from the server-provided `Workout | null`. Reads API errors with `isApiError` and `readJson` from `src/lib/api-error.ts`. Each set has a status: `saved`, `saving` or `unsaved` (with the failed operation and error code).
- Adding creates the id with `crypto.randomUUID()` and `position` = highest position in that exercise + 1, shows the row at once and sends it. The next set can be added while the previous one is saving.
- Requests time out after 10 s (`AbortSignal.timeout`), which counts as a network error. Retry happens only when the user clicks "Ponów" and always sends the current values.
- A failed edit keeps the new values as unsaved. A failed delete keeps the row. DELETE with 404 `set_not_found` removes the row.
- 404 `workout_not_found`/`day_not_found` switches the screen to "Ten trening już nie istnieje" with a link to `/`. 409 `workout_finished` shows the message and asks the user to refresh.
- 401 keeps all state and exposes the "sign in in a new tab" state.
- `beforeunload` warns while any set is `saving` or `unsaved`.
- `finish()` is unavailable while any set is `saving` or `unsaved`.

#### 3. Workout components

**Files**: `src/components/workouts/WorkoutView.tsx`, `ExerciseCard.tsx`, `SetForm.tsx`, `SetRow.tsx` (all new, in `src/components/workouts/`)

**Intent**: The screen the user operates between sets; the typical set takes two taps.

**Contract**: Only token roles; every control uses `size="touch"` or the same height.
- `WorkoutView` states:
  - no workout → "Rozpocznij trening";
  - unfinished → set logging, with "Zakończ trening" at the bottom;
  - unfinished from another day → "Kontynuuj" / "Zakończ tamten i zacznij nowy". The second option finishes the old workout, then starts a new one; if the start fails, the finished view remains with its start button. "Kontynuuj" is remembered in `sessionStorage` per workout and date, so a reload on the same day does not ask again;
  - finished → date, editable sets, "Rozpocznij nowy trening", no "Dodaj serię";
  - workout gone → message and a link to `/`.
- `ExerciseCard`: name, target sets, note, set rows, "Dodaj serię". Only one form is open per exercise.
- `SetForm`: labelled weight (`inputMode="decimal"`) and reps (`inputMode="numeric"`), "Zapisz", "Anuluj", inline validation in Polish. In edit mode it also has "Usuń", which acts immediately without confirmation.
- `SetRow`: tapping opens the edit form; it is disabled while saving; "Niezapisana" + "Ponów" on failure. Status changes are announced (`role="status"`/`alert`).
- An empty exercise list shows a short message instead of a blank page.

#### 4. Day page

**File**: `src/pages/plans/[id]/days/[dayId].astro`

**Intent**: Load the plan day and its workout on the server and render the island.

**Contract**: `getPlanDay` (404 as today) and `getDayWorkout`; passes the day, workout and `startedOnAnotherDay` result to `WorkoutView` with `client:load`. If only the workout query fails, show an error with "Spróbuj ponownie", never the "no workout" state. Sets `Cache-Control: private, no-store`. Palette literals are replaced with token roles.

#### 5. Visual gate and lint list

**Files**: `src/pages/dev/kitchen-sink.astro`, `eslint.config.js`

**Intent**: Follow the project's UI contract for new states and cleaned views.

**Contract**: Kitchen sink shows: set form (empty, prefilled, invalid), set row (saved, saving, unsaved), and `WorkoutView` (no workout, active, from another day, finished, gone). The day page and `src/components/workouts/*.tsx` go on `tokenOnlyFiles`.

### Success Criteria:

#### Automated Verification:

- Type checking passes: `npx astro check`
- Linting passes, with the day page and workout components on `tokenOnlyFiles`: `npm run lint`
- Build passes: `npm run build`
- Smoke still passes: `BASE_URL=http://localhost:4321 npm run smoke`

#### Manual Verification:

- For targets 15 · 12 · 10 · 8, after saving 60 kg × 15 the set 2 form shows 60 and 12, and set 5 has empty reps
- `22,5` and `22.5` both save as 22,5 kg, weight 0 shows "bez obciążenia", and an empty weight is rejected
- With DevTools offline, a set becomes "Niezapisana", finishing is blocked, closing the tab warns, and "Ponów" after reconnecting saves exactly one set
- Closing and reopening the tab before finishing shows all saved sets
- With `started_at` moved to yesterday, the page asks what to do, and both choices work
- After finishing, 800 kg can be corrected to 80 kg, also after leaving and reopening the page
- An unfinished workout whose only set was deleted stays, and can be finished
- Deleting the plan in another tab and then saving a set shows the "trening już nie istnieje" screen
- Kitchen sink states look right at 375px width, and the keyboard focus is visible

**Implementation Note**: After automated verification passes, pause for manual confirmation before the next phase.

---

## Phase 4: Deploy and docs

### Overview

Apply the migration to hosted Supabase, verify on a real phone, and update the project documents.

### Changes Required:

#### 1. Production migration (approval gate)

**File**: none (hosted Supabase)

**Intent**: Make the tables available before the preview and production code need them.

**Contract**: The S-05 PR is merged to `main` before the S-03 PR; rebase this branch on `origin/main` after that merge. Confirm `20261231120000_plan_delete` is already applied to hosted Supabase, check that `npx supabase db push --dry-run` lists only the S-03 migration, and run `npx supabase db push` only after the user approves. Preview and production share this database.

#### 2. Documents

**Files**: `CLAUDE.md` (`AGENTS.md` is a symlink to it), `context/deployment/deploy-plan.md`

**Intent**: Keep agents and the deployed-state record current.

**Contract**: `deploy-plan.md` gets the migration name and date. `CLAUDE.md` changes only where facts became outdated: what smoke covers, and that worktrees share the local Supabase database, so use `migration up` and never `db reset` without asking.

### Success Criteria:

#### Automated Verification:

- Hosted Supabase lists the S-03 migration as applied: `npx supabase migration list`
- PR checks `ci` and `smoke` are green: `gh pr checks`

#### Manual Verification:

- On a phone, on the Vercel preview: a whole workout from start to "Zakończ trening" works, and a typical set takes a few seconds
- A second Google account gets 404 on the first account's day page
- After the merge, one workout on production saves and is still there after a reload

**Implementation Note**: Merging to `main` deploys production and is the user's decision.

---

## Testing Strategy

### Unit Tests:

- None; the project has no runner. Pure functions (`parseWeight`, `nextSetDefaults`, `startedOnAnotherDay`) are kept separate so tests can be added later.

### Integration Tests:

- `npm run smoke`, locally and in CI: start, idempotent save, validation, finish, edit after finish, delete, 404 after plan deletion, second-account isolation.

### Manual Testing Steps:

1. Phase 1: SQL checks as two users inside a rolled-back transaction.
2. Phase 3: phone-sized viewport, offline mode, an old workout, and a plan deleted in another tab.
3. Phase 4: a full workout on a real phone. Use the HTTPS preview: `crypto.randomUUID()` is unavailable over plain HTTP on a LAN address.

## Performance Considerations

- Adding a set is one insert after the middleware's auth check; functions and database are both in Frankfurt. The row appears immediately, so the user does not wait for the response.
- The day page makes two queries, which can run in parallel. There is no polling and no automatic retry, in line with the Vercel Hobby overage risk.

## Migration Notes

- Additive only; no existing table changes. `vercel rollback` leaves the new tables in place, which older code ignores.
- Order: S-05's `20261231120000_plan_delete.sql` first, S-03's second, both locally and on hosted Supabase. If another migration with a later timestamp lands on `main` before this one is pushed, rename the S-03 file; if it is already applied locally, agree on the repair with the user instead of resetting.

## References

- Roadmap: `context/foundation/roadmap.md` (S-03; S-04 and S-06 depend on this)
- Requirements: `context/foundation/prd.md` (US-01, FR-009, FR-011, FR-012, NFR)
- Lessons: `context/foundation/lessons.md` (API error shape)
- Pattern for migration, RLS and service: `supabase/migrations/20261228120000_plan_import.sql`, `src/lib/services/plans.ts`
- S-05 plan: `context/changes/plan-list-and-delete/plan.md` (on `feature/S05-plan-list-and-delete`)
- Pattern for API and hook: `src/pages/api/plans/import.ts`, `src/components/hooks/useImportPlan.ts`
- Earlier plan: `context/archive/2026-12-27-plan-import/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Data schema

#### Automated

- [x] 1.1 S-03 migration timestamp is the latest in `supabase/migrations/` and `20261231120000_plan_delete.sql` is present — 108c63b
- [x] 1.2 Migration applies without a reset: `npx supabase migration up` — 108c63b
- [x] 1.3 Database lint reports no errors: `npx supabase db lint` — 108c63b
- [x] 1.4 Type checking passes: `npx astro check` — 108c63b
- [x] 1.5 Linting passes: `npm run lint` — 108c63b

#### Manual

- [x] 1.6 In SQL as user A: a set for an exercise of another day, a set in a finished workout, and a second unfinished workout for the same day are all rejected — 108c63b
- [x] 1.7 In SQL as user B: A's workouts and sets are not visible, and updating or deleting them affects 0 rows — 108c63b
- [x] 1.8 In SQL as user A: updating `workout_id`, `exercise_id` or `user_id` is denied, while updating `weight_kg` in a finished workout works — 108c63b
- [x] 1.9 Deleting a plan removes its workouts and sets — 108c63b

### Phase 2: Service, API and smoke

#### Automated

- [x] 2.1 Type checking passes: `npx astro check` — 195f218
- [x] 2.2 Linting passes: `npm run lint` — 195f218
- [x] 2.3 Build passes: `npm run build` — 195f218
- [x] 2.4 Smoke passes against local Supabase, including the new steps: `BASE_URL=http://localhost:4321 npm run smoke` — 195f218
- [x] 2.5 `src/lib/services/plans.ts` has no changes from this branch: `git diff feature/S05-plan-list-and-delete -- src/lib/services/plans.ts` is empty (after the S-05 merge, compare with `origin/main` instead) — 195f218

#### Manual

- [x] 2.6 After a plan is deleted, saving a set returns 404 with a body of exactly `{ "error": { "code", "message" } }` and a message a user can understand — 195f218

### Phase 3: Workout screen

#### Automated

- [x] 3.1 Type checking passes: `npx astro check` — 8887129
- [x] 3.2 Linting passes, with the day page and workout components on `tokenOnlyFiles`: `npm run lint` — 8887129
- [x] 3.3 Build passes: `npm run build` — 8887129
- [x] 3.4 Smoke still passes: `BASE_URL=http://localhost:4321 npm run smoke` — 8887129

#### Manual

- [x] 3.5 For targets 15 · 12 · 10 · 8, after saving 60 kg × 15 the set 2 form shows 60 and 12, and set 5 has empty reps — 8887129
- [x] 3.6 `22,5` and `22.5` both save as 22,5 kg, weight 0 shows "bez obciążenia", and an empty weight is rejected — 8887129
- [x] 3.7 With DevTools offline, a set becomes "Niezapisana", finishing is blocked, closing the tab warns, and "Ponów" after reconnecting saves exactly one set — 8887129
- [x] 3.8 Closing and reopening the tab before finishing shows all saved sets — 8887129
- [x] 3.9 With `started_at` moved to yesterday, the page asks what to do, and both choices work — 8887129
- [x] 3.10 After finishing, 800 kg can be corrected to 80 kg, also after leaving and reopening the page — 8887129
- [x] 3.11 An unfinished workout whose only set was deleted stays, and can be finished — 8887129
- [x] 3.12 Deleting the plan in another tab and then saving a set shows the "trening już nie istnieje" screen — 8887129
- [x] 3.13 Kitchen sink states look right at 375px width, and the keyboard focus is visible — 8887129

### Phase 4: Deploy and docs

#### Automated

- [x] 4.1 Hosted Supabase lists the S-03 migration as applied: `npx supabase migration list` — 8d6018d
- [x] 4.2 PR checks `ci` and `smoke` are green: `gh pr checks` — 8d6018d

#### Manual

- [x] 4.3 On a phone, on the Vercel preview: a whole workout from start to "Zakończ trening" works, and a typical set takes a few seconds — 8d6018d
- [x] 4.4 A second Google account gets 404 on the first account's day page — 8d6018d
- [x] 4.5 After the merge, one workout on production saves and is still there after a reload — 8d6018d
