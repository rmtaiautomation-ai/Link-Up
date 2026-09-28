-- Robots Helper — Module 9
-- Administration, Settings & Invitations

-- ---------------------------------------------------------------------------
-- 1. user_preferences table
-- ---------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id                   uuid primary key references public.profiles (id) on delete cascade,
  theme                     text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notify_messages           boolean not null default true,
  notify_meetings           boolean not null default true,
  notify_client_bookings    boolean not null default true,
  notify_follow_ups         boolean not null default true,
  meeting_reminder_timing   int not null default 35, -- 30 minutes + 5 minutes
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

create policy user_preferences_select_own on public.user_preferences
  for select to authenticated using (user_id = auth.uid());

create policy user_preferences_update_own on public.user_preferences
  for update to authenticated using (user_id = auth.uid());

create policy user_preferences_insert_own on public.user_preferences
  for insert to authenticated with check (user_id = auth.uid());

grant select, insert, update on public.user_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- 2. New Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, description, hidden) values
  ('teams.manage_clients', 'Manage team clients', false),
  ('teams.manage_follow_ups', 'Manage team follow-ups', false),
  ('integrations.manage', 'Manage organization integrations', false)
on conflict (key) do update
  set description = excluded.description,
      hidden      = excluded.hidden;

insert into public.role_permissions (role, permission_key) values
  ('primary_admin', 'teams.manage_clients'),
  ('primary_admin', 'teams.manage_follow_ups'),
  ('primary_admin', 'integrations.manage'),
  ('administrator', 'teams.manage_clients'),
  ('administrator', 'teams.manage_follow_ups'),
  ('administrator', 'integrations.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3. invitations table
-- ---------------------------------------------------------------------------
create table if not exists public.invitations (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  email        text not null,
  token        text not null unique,
  role         public.org_role not null default 'team_member',
  team_id      uuid references public.teams (id) on delete set null,
  created_by   uuid not null references public.profiles (id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  accepted_at  timestamptz
);

create index if not exists invitations_org_idx on public.invitations (org_id);
create index if not exists invitations_token_idx on public.invitations (token);

alter table public.invitations enable row level security;

-- Admin can see all invitations for their org
create policy invitations_select_admin on public.invitations
  for select to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

-- Admin can insert invitations
create policy invitations_insert_admin on public.invitations
  for insert to authenticated
  with check (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

-- Admin can update invitations (e.g. revoke)
create policy invitations_update_admin on public.invitations
  for update to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

grant select, insert, update on public.invitations to authenticated;

-- Allow anonymous users to read an invitation by token so they can accept it
create policy invitations_select_anon on public.invitations
  for select to anon
  using (revoked_at is null and expires_at > now() and accepted_at is null);

grant select on public.invitations to anon;

-- ---------------------------------------------------------------------------
-- 4. org_integrations table (for connection status only)
-- ---------------------------------------------------------------------------
create table if not exists public.org_integrations (
  org_id       uuid not null references public.organizations (id) on delete cascade,
  provider     text not null, -- 'google_auth', 'cal_com', 'jitsi', 'google_drive'
  is_connected boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (org_id, provider)
);

alter table public.org_integrations enable row level security;

create policy org_integrations_select on public.org_integrations
  for select to authenticated
  using (public.is_org_member(org_id));

-- Only admins can update
create policy org_integrations_update_admin on public.org_integrations
  for update to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

create policy org_integrations_insert_admin on public.org_integrations
  for insert to authenticated
  with check (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

grant select, insert, update on public.org_integrations to authenticated;
