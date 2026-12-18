-- usage_events_meeting_briefing: allow the meeting briefing app (meeting-briefing) to record usage.
--   meeting-briefing = 미팅 브리핑 앱 (D:\pjt\sales-portal tools/briefing-app, no login)
--
-- HOW TO APPLY: run this whole file in the Supabase SQL editor of the shared project,
-- after usage_events.sql and usage_events_more_tools.sql.
-- Idempotent: running it again leaves the same single tool constraint and the same policy.
-- Applied live on 2026-12-18 (project luxdmyvuqceatjlvoaka).
--
-- The briefing app has no login, so it inserts with the anon key. The new anon policy
-- accepts only this tool, no email, and its two actions. Grants are unchanged
-- (anon already has INSERT on the table and USAGE on the identity sequence).
-- Limit: the anon key is public, so anyone can insert rows of this exact shape
-- (same level as gmail-designer).

begin;

do $$
declare
  c record;
begin
  -- Drop every CHECK constraint on usage_events whose definition mentions the tool column.
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.usage_events'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~ '\mtool\M'
  loop
    execute format('alter table public.usage_events drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.usage_events
  add constraint usage_events_tool_check
  check (tool in (
    'quote-builder',
    'gmail-designer',
    'template-copy',
    'sales-portal',
    'platform-demo',
    'sales-kpi',
    'meeting-briefing'
  ));

drop policy if exists usage_events_insert_anon_briefing on public.usage_events;
create policy usage_events_insert_anon_briefing
  on public.usage_events
  for insert
  to anon
  with check (
    tool = 'meeting-briefing'
    and user_email is null
    and action in ('briefing_generate', 'closure_lookup')
  );

commit;

-- Check: select conname, pg_get_constraintdef(oid) from pg_constraint
--        where conrelid = 'public.usage_events'::regclass and contype = 'c';
--        select policyname, roles, with_check from pg_policies where tablename = 'usage_events';
