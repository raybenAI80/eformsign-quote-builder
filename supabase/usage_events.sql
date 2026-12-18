-- usage_events: shared usage-count table for internal tools
-- (quote-builder = 견적서 빌더, gmail-designer = Gmail extension, template-copy = 템플릿 복제 웹,
-- sales-portal = 영업 단계 기준, platform-demo = 플랫폼 데모, sales-kpi = 영업 KPI 리포트,
-- meeting-briefing = 미팅 브리핑 앱).
-- Databases created before these tools were added: also run usage_events_more_tools.sql
-- and usage_events_meeting_briefing.sql.
--
-- HOW TO APPLY: run this whole file in the Supabase SQL editor of the shared project.
-- Nothing is recorded until this file has been applied. Clients fail silently before that.
-- The file is idempotent: running it again does not duplicate objects or data.
--
-- Records only which feature was used and when. Never quote content, customer names,
-- company names, amounts or customer emails (meta is limited to non-sensitive values).

create table if not exists public.usage_events (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  tool           text not null check (tool in ('quote-builder', 'gmail-designer', 'template-copy', 'sales-portal', 'platform-demo', 'sales-kpi', 'meeting-briefing')),
  action         text not null check (length(action) <= 40 and action ~ '^[a-z0-9_]+$'),
  user_email     text null check (user_email is null or user_email ~* '@forcs\.com$'),
  client_version text null check (client_version is null or length(client_version) <= 20),
  meta           jsonb not null default '{}'::jsonb check (pg_column_size(meta) < 2000)
);

alter table public.usage_events enable row level security;

-- Logged-in @forcs.com users may insert rows only under their own email.
drop policy if exists usage_events_insert_authenticated on public.usage_events;
create policy usage_events_insert_authenticated
  on public.usage_events
  for insert
  to authenticated
  with check (
    user_email = (auth.jwt() ->> 'email')
    and (auth.jwt() ->> 'email') ~* '@forcs\.com$'
  );

-- The Gmail extension has no login: anonymous inserts are allowed only for that tool.
drop policy if exists usage_events_insert_anon on public.usage_events;
create policy usage_events_insert_anon
  on public.usage_events
  for insert
  to anon
  with check (tool = 'gmail-designer');

-- The meeting briefing app has no login either: anonymous inserts only for that tool,
-- with no email and only its two actions.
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

-- No one reads through the API: only the project owner reads, in the Supabase dashboard
-- (the dashboard's postgres role bypasses RLS). Drop the earlier read policy if it exists.
drop policy if exists usage_events_select_authenticated on public.usage_events;

-- No select/update/delete policies: rows cannot be read, changed or removed through the API.

-- Start from no privileges (Supabase grants everything on new tables in public by default),
-- then allow only insert. Inserts use return=minimal, so no select is needed.
revoke all on public.usage_events from anon, authenticated;
grant insert on public.usage_events to anon, authenticated;
-- Identity columns ("generated always") use an owned sequence; grant usage so inserts work.
do $$
declare
  seq text := pg_get_serial_sequence('public.usage_events', 'id');
begin
  if seq is not null then
    execute format('grant usage on sequence %s to anon, authenticated', seq);
  end if;
end
$$;

-- Daily counts in Korean time. security_invoker makes the view obey the table's RLS.
create or replace view public.usage_daily
  with (security_invoker = true)
as
select
  (created_at at time zone 'Asia/Seoul')::date as day,
  tool,
  action,
  count(*)                    as events,
  count(distinct user_email)  as users
from public.usage_events
group by 1, 2, 3;

-- Read the daily counts in the dashboard SQL editor: select * from public.usage_daily order by day desc;
revoke all on public.usage_daily from anon, authenticated;
