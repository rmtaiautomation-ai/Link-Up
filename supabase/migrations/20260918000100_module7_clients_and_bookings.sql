-- Robots Helper — Module 7
-- 01. Client schema, meeting extensions, booking types.

-- ---------------------------------------------------------------------------
-- 1. Extend notification_kind enum
-- ---------------------------------------------------------------------------
alter type public.notification_kind add value if not exists 'client_waiting';

-- ---------------------------------------------------------------------------
-- 2. New table: public.clients
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id),
  name           text not null,
  email          text not null,
  company_name   text,
  pipeline_stage text not null default 'new_booking',
  created_at     timestamptz not null default now()
);

comment on table public.clients is
  'Basic client record created from booking events (Module 7).';

create index if not exists clients_org_email_idx on public.clients (org_id, email);

-- ---------------------------------------------------------------------------
-- 3. Extend public.meetings
-- ---------------------------------------------------------------------------
alter table public.meetings
  add column if not exists client_id    uuid references public.clients (id),
  add column if not exists booking_uid  text unique,
  add column if not exists timezone     text,
  add column if not exists notes        text;

-- Update status and meeting_type constraints safely
do $$
declare
  r record;
begin
  -- Drop check constraints on status
  for r in (
    select conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.meetings'::regclass
      and a.attname = 'status'
      and c.contype = 'c'
  ) loop
    execute 'alter table public.meetings drop constraint if exists ' || quote_ident(r.conname);
  end loop;

  -- Drop check constraints on meeting_type
  for r in (
    select conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.meetings'::regclass
      and a.attname = 'meeting_type'
      and c.contype = 'c'
  ) loop
    execute 'alter table public.meetings drop constraint if exists ' || quote_ident(r.conname);
  end loop;
end $$;

-- Add updated constraints
alter table public.meetings add constraint meetings_status_check
  check (status in ('pending', 'ringing', 'active', 'declined', 'missed', 'ended', 'scheduled', 'waiting', 'in_progress', 'cancelled'));

alter table public.meetings add constraint meetings_meeting_type_check
  check (meeting_type in ('call', 'team_meeting', 'instant', 'client'));

-- ---------------------------------------------------------------------------
-- 4. New table: public.booking_type_mappings
-- ---------------------------------------------------------------------------
create table if not exists public.booking_type_mappings (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  booking_type text not null,
  team_id      uuid not null references public.teams (id),
  created_at   timestamptz not null default now(),
  constraint booking_type_mappings_unique_type unique (org_id, booking_type)
);

comment on table public.booking_type_mappings is
  'Maps a Cal.com booking type string to a specific Robots Helper team.';

-- ---------------------------------------------------------------------------
-- 5. RLS
-- ---------------------------------------------------------------------------
-- Enable RLS
alter table public.clients enable row level security;
alter table public.booking_type_mappings enable row level security;

-- Authenticated org members can read clients
create policy clients_select_org
  on public.clients for select
  to authenticated
  using (public.is_org_member(org_id));

-- Admins can manage booking type mappings
create policy booking_type_mappings_select_org
  on public.booking_type_mappings for select
  to authenticated
  using (public.is_org_member(org_id));

create policy booking_type_mappings_all_admin
  on public.booking_type_mappings for all
  to authenticated
  using (
    public.is_org_member(org_id)
    and exists (
      select 1 from public.org_members
      where user_id = auth.uid() and org_id = booking_type_mappings.org_id and role in ('primary_admin', 'administrator')
    )
  );

-- Grants
grant select, insert, update, delete on public.clients to authenticated;
grant select, insert, update, delete on public.booking_type_mappings to authenticated;
