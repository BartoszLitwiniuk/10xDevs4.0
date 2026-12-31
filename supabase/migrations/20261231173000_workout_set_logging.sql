-- Workout set logging (change: workout-set-logging).
-- One row per execution of a plan day and one row per logged set, with per-user
-- RLS. Both tables go with the plan via "on delete cascade" (contract with S-05).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One execution of a plan day; finished_at is null while the workout is in progress.
-- user_id is denormalised so RLS can check ownership without joins on SELECT.
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.plan_days on delete cascade,
  user_id uuid not null default auth.uid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz null
);

-- At most one unfinished workout per day, so a repeated start cannot create a second one.
create unique index workouts_one_unfinished_per_day_idx on public.workouts (day_id)
  where finished_at is null;

create index workouts_day_id_finished_at_idx on public.workouts (day_id, finished_at desc);

-- One logged set. The browser supplies id, so a retried save cannot create a duplicate.
-- weight_kg: 0 means no added load. position orders the sets of an exercise; it is not
-- unique because two tabs may pick the same value (read order: position, created_at, id).
create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts on delete cascade,
  exercise_id uuid not null references public.plan_exercises on delete cascade,
  user_id uuid not null default auth.uid(),
  position int not null check (position >= 0),
  weight_kg numeric(5, 2) not null check (weight_kg >= 0),
  reps int not null check (reps between 1 and 999),
  created_at timestamptz not null default now()
);

create index workout_sets_workout_id_idx on public.workout_sets (workout_id);
create index workout_sets_exercise_id_idx on public.workout_sets (exercise_id);

-- ---------------------------------------------------------------------------
-- Privileges: anon gets nothing; authenticated only what the policies allow.
-- UPDATE is limited to columns, so a row can never move to another parent or user.
-- ---------------------------------------------------------------------------

revoke all on public.workouts, public.workout_sets from anon, authenticated;

grant select, insert, update (finished_at) on public.workouts to authenticated;
grant select, insert, update (weight_kg, reps), delete on public.workout_sets to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;

-- workouts: owner reads and finishes own rows; starts only on own day. No DELETE.
create policy workouts_select_own on public.workouts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy workouts_insert_own on public.workouts
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.plan_days d
      where d.id = workouts.day_id and d.user_id = (select auth.uid())
    )
  );

create policy workouts_update_own on public.workouts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- workout_sets: owner reads, edits and deletes own rows, also after the workout is
-- finished (FR-012); inserts only into an own unfinished workout, for an exercise of its day.
create policy workout_sets_select_own on public.workout_sets
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy workout_sets_insert_own on public.workout_sets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.workouts w
      join public.plan_exercises e on e.day_id = w.day_id
      where w.id = workout_sets.workout_id
        and w.user_id = (select auth.uid())
        and w.finished_at is null
        and e.id = workout_sets.exercise_id
        and e.user_id = (select auth.uid())
    )
  );

create policy workout_sets_update_own on public.workout_sets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy workout_sets_delete_own on public.workout_sets
  for delete to authenticated
  using (user_id = (select auth.uid()));
