-- usage_events: shared usage-count table for internal tools
-- (quote-builder = 견적서 빌더, gmail-designer = Gmail extension).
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
  tool           text not null check (tool in ('quote-builder', 'gmail-designer')),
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

-- Only logged-in @forcs.com users may read.
drop policy if exists usage_events_select_authenticated on public.usage_events;
create policy usage_events_select_authenticated
  on public.usage_events
  for select
  to authenticated
  using ((auth.jwt() ->> 'email') ~* '@forcs\.com$');

-- No update/delete policies: rows cannot be changed or removed through the API.

grant insert on public.usage_events to anon, authenticated;
grant select on public.usage_events to authenticated;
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

grant select on public.usage_daily to authenticated;
