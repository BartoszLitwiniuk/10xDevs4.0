# Workout Set Logging (S-03) — Plan Brief

> Full plan: `context/changes/workout-set-logging/plan.md`

## What & Why

Turn the read-only day page into a workout where every set (weight + reps) is saved immediately. This is the milestone's north star: getting through a whole workout at the gym without Excel.

## Starting Point

Users can import a plan and view its days and exercises. There are no workout tables and no API for them, and the day page is static.

## Desired End State

The user opens a day, taps "Rozpocznij trening", logs sets with about two taps each, and taps "Zakończ trening". The last finished workout stays editable on the same page. A failed save is always visible and can be repeated without creating a duplicate.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Unfinished workout from another day | Ask: "Kontynuuj" or "Zakończ tamten i zacznij nowy" | Keeps two weeks from merging into one workout | Plan |
| Meaning of "another day" | Different calendar date of the start, Europe/Warsaw | Same time zone as plan names | Plan |
| Starting a workout | Explicit button, saved at once | A reload never undoes the start | Plan |
| Correcting after finishing | Edit and delete in the last finished workout; no adding | Meets FR-012 without a history view | Plan |
| Failed save | "Niezapisana" + manual "Ponów", id from the browser | Clear state, no duplicates, no retry loops | Plan |
| Weight | Required, 0–999.99 kg, decimals; 0 = no load | Always one number for S-04 to work with | Plan |
| Form defaults | Weight of the previous set in this workout, reps from the plan target | A typical set takes two taps | Plan |
| Deleting a set | "Usuń" inside the edit form, immediate | Two deliberate taps without a dialog | Plan |
| Workout with no sets | Stays and can be finished | User's choice; S-04 must handle it | Plan |
| Plan deleted meanwhile | Cascade; set save returns 404 `{ error: { code, message } }` | Contract with S-05 | User |
| Code location | New `src/lib/services/workouts.ts`; `plans.ts` untouched; `src/lib/api-error.ts` reused from S-05 | Contract with S-05 | User |
| Start of work | After S-05 Phase 1 is committed on `feature/S05-plan-list-and-delete` and this branch is rebased on it | Work starts without waiting for the S-05 merge, and the migration order in the shared database holds | User |

## Scope

**In scope:** two tables with RLS, workout and set API, workout screen, smoke coverage, production migration.

**Out of scope:** suggestions and previous result (S-04), history view, adding sets to a finished workout, offline mode and local copies, plan deletion (S-05), plan editing (S-06).

## Architecture / Approach

The day page loads the day and its workout on the server and passes them to one React island. The island sends each change to thin JSON routes, which call `workouts.ts`. Postgres enforces ownership, one unfinished workout per day, and that a set's exercise belongs to the workout's day.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Data schema | `workouts`, `workout_sets`, RLS, types | Migration order in the shared database |
| 2. Service, API and smoke | Idempotent saves, 404 contract, CI coverage | RLS errors must become 404, not 500 |
| 3. Workout screen | The full flow on a phone | Unsaved sets on weak Wi-Fi |
| 4. Deploy and docs | Production migration, phone test | Preview and production share one database |

**Prerequisites:** S-05 Phase 1 committed and this branch rebased on `feature/S05-plan-list-and-delete`; `20261231120000_plan_delete.sql` applied locally; Docker running; for Phase 4, S-05 merged to `main` and user approval for `db push`.
**Estimated effort:** 4 phases, each ending with your manual check. The start date depends on S-05 Phase 1.

## Open Risks & Assumptions

- S-05 Phase 1 is planned but not committed yet (2026-12-31), and the hard deadline is 2027-01-10; a delay there moves S-03 and S-04.
- S-05 keeps changing while S-03 is built on its branch, so S-03 may need further rebases. S-05 still has to reach `main` first.
- Closing the tab despite the warning loses a set that was not saved.
- Finishing an empty workout makes it the "last workout" on the day page, so the earlier one can no longer be edited.

## Success Criteria (Summary)

- A whole workout can be logged on a phone, a few seconds per set, and every saved set survives closing the app.
- Losing the network never silently loses or duplicates a set.
- No user can see or change another user's workouts.
