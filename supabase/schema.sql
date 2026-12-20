-- Lift Log sync schema for Supabase (free tier is plenty).
-- Run this in your Supabase project: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- It is safe to run again; re-running applies the latest rules without touching your data.
--
-- Every app record (workout, routine, body entry, custom exercise, settings) is stored as one row
-- with its JSON in `data`. Row Level Security makes sure each user only ever sees their own rows.

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  table_name text not null,
  record_id text not null,
  updated_at_client bigint not null,
  deleted boolean not null default false,
  data jsonb not null,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, table_name, record_id)
);

create index if not exists records_user_server_ts on public.records (user_id, server_updated_at);

-- Sanity limits so nobody can stuff junk into the database:
-- only the app's own record types, short ids, and at most ~256 KB per record.
alter table public.records drop constraint if exists records_table_name_ok;
alter table public.records add constraint records_table_name_ok
  check (table_name in ('workouts', 'routines', 'customExercises', 'body', 'settings'));
alter table public.records drop constraint if exists records_record_id_ok;
alter table public.records add constraint records_record_id_ok check (char_length(record_id) between 1 and 100);
alter table public.records drop constraint if exists records_data_size_ok;
alter table public.records add constraint records_data_size_ok check (pg_column_size(data) <= 262144);

alter table public.records enable row level security;

-- Only signed-in users can reach the table (needed when "Grant API access to new tables
-- automatically" is off). RLS below still limits each user to their own rows.
revoke all on public.records from anon, public;
grant select, insert, update, delete on public.records to authenticated;

drop policy if exists "own rows" on public.records;
create policy "own rows" on public.records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Cap rows per user (about 30 years of daily workouts) so one account can't fill the free tier.
create or replace function public.records_row_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.records where user_id = new.user_id) >= 20000 then
    raise exception 'Storage limit reached for this account';
  end if;
  return new;
end;
$$;
revoke all on function public.records_row_cap() from public, anon, authenticated;

drop trigger if exists records_row_cap on public.records;
create trigger records_row_cap before insert on public.records
  for each row execute function public.records_row_cap();

-- Upsert that keeps whichever version was edited last (last-write-wins).
-- Runs as the calling user, so Row Level Security still applies.
create or replace function public.upsert_records(records jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if jsonb_array_length(records) > 500 then
    raise exception 'Too many records in one request';
  end if;
  insert into public.records as r (user_id, table_name, record_id, updated_at_client, deleted, data, server_updated_at)
  select auth.uid(), x.table_name, x.record_id, x.updated_at_client, x.deleted, x.data, clock_timestamp()
  from jsonb_to_recordset(records) as x(table_name text, record_id text, updated_at_client bigint, deleted boolean, data jsonb)
  on conflict (user_id, table_name, record_id) do update
    set updated_at_client = excluded.updated_at_client,
        deleted = excluded.deleted,
        data = excluded.data,
        server_updated_at = clock_timestamp()
    where r.updated_at_client < excluded.updated_at_client;
end;
$$;

revoke all on function public.upsert_records(jsonb) from public, anon;
grant execute on function public.upsert_records(jsonb) to authenticated;
