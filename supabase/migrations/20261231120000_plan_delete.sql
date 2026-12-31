-- Plan delete (change: plan-list-and-delete).
-- Lets the owner delete their own plan (FR-007). plan_days and plan_exercises
-- go with it via "on delete cascade"; cascades bypass RLS, so the child tables
-- need no DELETE grant or policy.

grant delete on public.plans to authenticated;

create policy plans_delete_own on public.plans
  for delete to authenticated
  using (user_id = (select auth.uid()));
