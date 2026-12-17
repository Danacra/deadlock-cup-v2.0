-- Deadlock Cup v3.16.0 / Tournament Hub
-- Run once in the existing Supabase SQL Editor. Safe to re-run.
-- Does NOT modify registrations, teams, matches, broadcast_state, or users.
begin;

create table if not exists public.tournament_hub_v316 (
  id smallint primary key default 1 check (id = 1),
  title text not null default 'Deadlock Cup' check (char_length(btrim(title)) between 1 and 100),
  start_date date not null default '2027-01-09',
  start_at timestamptz,
  stage text not null default 'registration' check (stage in ('registration','teams','matches','final','finished')),
  matches jsonb not null default '[]'::jsonb check (
    jsonb_typeof(matches) = 'array' and jsonb_array_length(matches) <= 100
  ),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  check (start_at is null or (start_at at time zone 'Europe/Warsaw')::date = start_date)
);

-- URL is deliberately stored separately so anonymous/non-admin visitors
-- cannot read it via the public schedule API.
create table if not exists public.tournament_hub_private_v316 (
  id smallint primary key default 1 check (id = 1),
  studio_url text check (studio_url is null or (
    char_length(studio_url) <= 600 and studio_url ~ '^https://[^[:space:]]+$'
  )),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

create or replace function public.touch_tournament_hub_v316()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_hub_v316 on public.tournament_hub_v316;
create trigger touch_hub_v316 before update on public.tournament_hub_v316
for each row execute function public.touch_tournament_hub_v316();
drop trigger if exists touch_hub_private_v316 on public.tournament_hub_private_v316;
create trigger touch_hub_private_v316 before update on public.tournament_hub_private_v316
for each row execute function public.touch_tournament_hub_v316();

insert into public.tournament_hub_v316 (id, title, start_date, stage)
values (1, 'Deadlock Cup', '2027-01-09', 'registration')
on conflict (id) do nothing;
insert into public.tournament_hub_private_v316 (id) values (1)
on conflict (id) do nothing;

alter table public.tournament_hub_v316 enable row level security;
alter table public.tournament_hub_private_v316 enable row level security;

revoke all on public.tournament_hub_v316 from public, anon, authenticated;
revoke all on public.tournament_hub_private_v316 from public, anon, authenticated;
grant select on public.tournament_hub_v316 to anon, authenticated;
grant update(title,start_date,start_at,stage,matches) on public.tournament_hub_v316 to authenticated;
grant select on public.tournament_hub_private_v316 to authenticated;
grant update(studio_url) on public.tournament_hub_private_v316 to authenticated;

drop policy if exists hub_read_v316 on public.tournament_hub_v316;
create policy hub_read_v316 on public.tournament_hub_v316
for select to anon, authenticated using (true);
drop policy if exists hub_admin_update_v316 on public.tournament_hub_v316;
create policy hub_admin_update_v316 on public.tournament_hub_v316
for update to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists hub_private_read_v316 on public.tournament_hub_private_v316;
create policy hub_private_read_v316 on public.tournament_hub_private_v316
for select to authenticated using ((select public.is_admin()));
drop policy if exists hub_private_update_v316 on public.tournament_hub_private_v316;
create policy hub_private_update_v316 on public.tournament_hub_private_v316
for update to authenticated using ((select public.is_admin()))
with check ((select public.is_admin()));

commit;
