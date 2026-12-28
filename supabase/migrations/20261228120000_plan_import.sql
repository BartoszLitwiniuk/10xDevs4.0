-- Plan import (change: plan-import).
-- Persistent shape of an imported training plan (plan -> days -> exercises),
-- a log of failed imports, per-user RLS, and a single all-or-nothing insert
-- path (create_plan). UPDATE/DELETE policies arrive with S-05/S-06.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One imported plan per row; name defaults to the import date (set by create_plan).
-- unrecognized_lines keeps the input lines the parser could not map (FR-004).
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  unrecognized_lines text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index plans_user_id_created_at_idx on public.plans (user_id, created_at desc);

-- Training days (units) of a plan, ordered by 0-based position.
-- user_id is denormalised so RLS can check ownership without joins on SELECT.
create table public.plan_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans on delete cascade,
  user_id uuid not null default auth.uid(),
  position int not null,
  name text not null,
  unique (plan_id, position)
);

-- Exercises of a day, ordered by 0-based position.
-- target_sets: array of { "reps": int | null }, 1..20 sets per exercise.
create table public.plan_exercises (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.plan_days on delete cascade,
  user_id uuid not null default auth.uid(),
  position int not null,
  name text not null,
  target_sets jsonb not null check (
    jsonb_typeof(target_sets) = 'array'
    and jsonb_array_length(target_sets) between 1 and 20
  ),
  note text null,
  unique (day_id, position)
);

-- Failed import attempts, for diagnosis (Vercel Hobby keeps logs for 1 h).
-- Never stores plan text; read via the Supabase dashboard only.
create table public.import_failures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  code text not null,
  model text not null,
  duration_ms int not null,
  input_chars int not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Privileges: anon gets nothing; authenticated only what the policies allow.
-- (Supabase default privileges grant all on new public tables to anon and
-- authenticated, so revoke first.)
-- ---------------------------------------------------------------------------

revoke all on public.plans, public.plan_days, public.plan_exercises, public.import_failures
  from anon, authenticated;

grant select, insert on public.plans, public.plan_days, public.plan_exercises to authenticated;
grant insert on public.import_failures to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.plans enable row level security;
alter table public.plan_days enable row level security;
alter table public.plan_exercises enable row level security;
alter table public.import_failures enable row level security;

-- plans: owner reads and inserts own rows.
create policy plans_select_own on public.plans
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy plans_insert_own on public.plans
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- plan_days: owner reads own rows; inserts only into own plan.
create policy plan_days_select_own on public.plan_days
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy plan_days_insert_own on public.plan_days
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.plans p
      where p.id = plan_id and p.user_id = (select auth.uid())
    )
  );

-- plan_exercises: owner reads own rows; inserts only into own day.
create policy plan_exercises_select_own on public.plan_exercises
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy plan_exercises_insert_own on public.plan_exercises
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.plan_days d
      where d.id = day_id and d.user_id = (select auth.uid())
    )
  );

-- import_failures: insert-only for the owner; no SELECT policy.
create policy import_failures_insert_own on public.import_failures
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- create_plan: inserts a plan with its days and exercises in one transaction.
-- security invoker, so the caller's RLS policies apply to every insert; any
-- constraint violation aborts the whole call and leaves no partial plan.
-- p_days: [{ "name": text, "exercises": [{ "name": text,
--            "target_sets": [{ "reps": int|null }], "note": text|null }] }]
-- ---------------------------------------------------------------------------

create function public.create_plan(p_days jsonb, p_unrecognized text[])
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_day_id uuid;
  v_day record;
  v_exercise record;
begin
  insert into public.plans (name, unrecognized_lines)
  values (
    to_char(now() at time zone 'Europe/Warsaw', 'DD.MM.YYYY'),
    coalesce(p_unrecognized, '{}')
  )
  returning id into v_plan_id;

  for v_day in
    select d.value, d.ordinality - 1 as position
    from jsonb_array_elements(p_days) with ordinality as d(value, ordinality)
  loop
    insert into public.plan_days (plan_id, position, name)
    values (v_plan_id, v_day.position, v_day.value ->> 'name')
    returning id into v_day_id;

    for v_exercise in
      select e.value, e.ordinality - 1 as position
      from jsonb_array_elements(v_day.value -> 'exercises') with ordinality as e(value, ordinality)
    loop
      insert into public.plan_exercises (day_id, position, name, target_sets, note)
      values (
        v_day_id,
        v_exercise.position,
        v_exercise.value ->> 'name',
        v_exercise.value -> 'target_sets',
        v_exercise.value ->> 'note'
      );
    end loop;
  end loop;

  return v_plan_id;
end;
$$;

revoke execute on function public.create_plan(jsonb, text[]) from public, anon;
grant execute on function public.create_plan(jsonb, text[]) to authenticated;
