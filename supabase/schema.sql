-- Lift Log sync schema for Supabase (free tier is plenty).
-- Run this once in your Supabase project: Dashboard -> SQL Editor -> New query -> paste -> Run.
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

alter table public.records enable row level security;

-- Expose the table to signed-in users through the Data API (needed when
-- "Grant API access to new tables automatically" is off). RLS below still limits each user to their own rows.
grant select, insert, update, delete on public.records to authenticated;
revoke all on public.records from anon;

drop policy if exists "own rows" on public.records;
create policy "own rows" on public.records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Upsert that keeps whichever version was edited last (last-write-wins).
create or replace function public.upsert_records(records jsonb)
returns void
language plpgsql
security invoker
as $$
begin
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

grant execute on function public.upsert_records(jsonb) to authenticated;
