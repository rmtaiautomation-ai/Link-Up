-- Robots Helper — Module 8
-- Client Records, Pipeline & Follow-Ups

-- ---------------------------------------------------------------------------
-- 1. Modify public.clients
-- ---------------------------------------------------------------------------
alter table public.clients
  add column if not exists phone text,
  add column if not exists responsible_team_id uuid references public.teams (id),
  add column if not exists outcome text,
  add column if not exists last_activity_at timestamptz not null default now(),
  add column if not exists is_archived boolean not null default false;

-- Add check constraint for pipeline_stage
do $$
declare
  r record;
begin
  for r in (
    select conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.clients'::regclass
      and a.attname = 'pipeline_stage'
      and c.contype = 'c'
  ) loop
    execute 'alter table public.clients drop constraint if exists ' || quote_ident(r.conname);
  end loop;
end $$;

alter table public.clients add constraint clients_pipeline_stage_check
  check (pipeline_stage in ('new_booking', 'meeting_scheduled', 'meeting_completed', 'follow_up', 'proposal', 'won', 'lost'));

-- Add check constraint for outcome
do $$
declare
  r record;
begin
  for r in (
    select conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.clients'::regclass
      and a.attname = 'outcome'
      and c.contype = 'c'
  ) loop
    execute 'alter table public.clients drop constraint if exists ' || quote_ident(r.conname);
  end loop;
end $$;

alter table public.clients add constraint clients_outcome_check
  check (outcome in ('interested', 'proposal_needed', 'proposal_sent', 'follow_up_needed', 'another_meeting', 'won', 'lost', 'not_a_fit'));

-- ---------------------------------------------------------------------------
-- 2. New table: public.client_follow_ups
-- ---------------------------------------------------------------------------
create table if not exists public.client_follow_ups (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id) on delete cascade,
  title          text not null,
  assigned_to_id uuid not null references auth.users (id),
  due_date       timestamptz not null,
  status         text not null default 'not_started',
  notes          text,
  created_at     timestamptz not null default now(),
  completed_at   timestamptz,
  constraint client_follow_ups_status_check check (status in ('not_started', 'in_progress', 'completed', 'cancelled'))
);

create index if not exists client_follow_ups_client_idx on public.client_follow_ups (client_id);
create index if not exists client_follow_ups_assigned_to_idx on public.client_follow_ups (assigned_to_id);

-- ---------------------------------------------------------------------------
-- 3. New table: public.client_notes
-- ---------------------------------------------------------------------------
create table if not exists public.client_notes (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete cascade,
  author_id   uuid not null references auth.users (id),
  text        text not null,
  created_at  timestamptz not null default now()
);

create index if not exists client_notes_client_idx on public.client_notes (client_id);

-- ---------------------------------------------------------------------------
-- 4. New table: public.client_activities
-- ---------------------------------------------------------------------------
create table if not exists public.client_activities (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete cascade,
  author_id   uuid references auth.users (id), -- Can be null for system-generated activities
  type        text not null,
  details     jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists client_activities_client_idx on public.client_activities (client_id);

-- ---------------------------------------------------------------------------
-- 5. RLS
-- ---------------------------------------------------------------------------
alter table public.client_follow_ups enable row level security;
alter table public.client_notes enable row level security;
alter table public.client_activities enable row level security;

-- We need to check if the user is part of the org the client belongs to.
-- Since follow_ups, notes, activities are children of clients, we join through clients.

-- Client Follow-Ups RLS
create policy client_follow_ups_select_org
  on public.client_follow_ups for select
  to authenticated
  using (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

create policy client_follow_ups_insert_org
  on public.client_follow_ups for insert
  to authenticated
  with check (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

create policy client_follow_ups_update_org
  on public.client_follow_ups for update
  to authenticated
  using (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

-- Client Notes RLS
create policy client_notes_select_org
  on public.client_notes for select
  to authenticated
  using (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

create policy client_notes_insert_org
  on public.client_notes for insert
  to authenticated
  with check (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

-- Client Activities RLS
create policy client_activities_select_org
  on public.client_activities for select
  to authenticated
  using (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

create policy client_activities_insert_org
  on public.client_activities for insert
  to authenticated
  with check (
    client_id in (
      select id from public.clients where public.is_org_member(org_id)
    )
  );

-- Grants
grant select, insert, update, delete on public.client_follow_ups to authenticated;
grant select, insert, update, delete on public.client_notes to authenticated;
grant select, insert, update, delete on public.client_activities to authenticated;
