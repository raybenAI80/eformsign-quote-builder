-- usage_events_more_tools: allow four more internal tools in public.usage_events.
--   template-copy  = 템플릿 회사 간 복제 웹
--   sales-portal   = 영업 단계 기준
--   platform-demo  = 플랫폼 데모(견적서 여정)
--   sales-kpi      = 영업 KPI 리포트
--
-- HOW TO APPLY: run this whole file in the Supabase SQL editor of the shared project,
-- after usage_events.sql. It only replaces the CHECK constraint on usage_events.tool.
-- Idempotent: running it again leaves the same single constraint.
--
-- No policy changes: all four tools have @forcs.com login, so they insert through the
-- existing usage_events_insert_authenticated policy (user_email = own JWT email).
-- Anonymous inserts stay limited to tool = 'gmail-designer'.

do $$
declare
  c record;
begin
  -- Drop every CHECK constraint on usage_events whose definition mentions the tool column
  -- (the inline check from usage_events.sql is auto-named, usually usage_events_tool_check).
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
    'sales-kpi'
  ));

-- Check: select conname, pg_get_constraintdef(oid) from pg_constraint
--        where conrelid = 'public.usage_events'::regclass and contype = 'c';
