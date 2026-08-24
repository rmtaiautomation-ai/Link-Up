-- Robots Helper — Module 1, Phase 2
-- 01. Enums and core tables.
--
-- Every relationship uses UUIDs. No name or email is ever a foreign key.
-- Nothing here grants access; RLS arrives in migration 04 and denies by default
-- until then.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.org_role as enum (
  'primary_admin',
  'administrator',
  'team_leader',
  'team_member'
);

create type public.member_status as enum (
  'active',
  'invited',
  'suspended'
);

create type public.team_role as enum (
  'leader',
  'member'
);

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------

create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  created_at  timestamptz not null default now(),
  archived_at timestamptz
);

comment on table public.organizations is
  'Tenants. Robots Helper itself is one row. Archived, never deleted.';

-- ---------------------------------------------------------------------------
-- profiles — 1:1 with auth.users
-- ---------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text,
  email        text,
  avatar_url   text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz
);

comment on table public.profiles is
  'One row per auth user, created by the handle_new_user trigger. id IS auth.users.id, '
  'which is what makes "one identity per person" true regardless of sign-in method.';

-- ---------------------------------------------------------------------------
-- org_members — who belongs to the org, at what role and status
-- ---------------------------------------------------------------------------

create table public.org_members (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations (id),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.org_role not null default 'team_member',
  status          public.member_status not null default 'invited',
  joined_at       timestamptz not null default now(),
  disabled_at     timestamptz,
  removed_at      timestamptz,
  -- 2FA structure only. Module 1 does not build enrolment; the schema carries the flag
  -- so the requirement can be enforced later without a migration on live data.
  mfa_enrolled_at timestamptz,
  constraint org_members_unique_user unique (org_id, user_id)
);

-- Rule 1: exactly one Primary Admin per organization. Enforced by the database,
-- so it holds against the app, a raw API call, or a stray SQL statement alike.
create unique index org_members_one_primary_admin
  on public.org_members (org_id)
  where role = 'primary_admin' and removed_at is null;

create index org_members_user_idx on public.org_members (user_id);
create index org_members_org_active_idx
  on public.org_members (org_id)
  where status = 'active' and removed_at is null;

comment on table public.org_members is
  'Membership is separate from authentication. Anyone may authenticate; only a row '
  'here with status = active grants access to the application.';

-- ---------------------------------------------------------------------------
-- teams — stored as data, never hard-coded
-- ---------------------------------------------------------------------------

create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id),
  name        text not null,
  slug        text not null,
  description text,
  created_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint teams_unique_slug unique (org_id, slug)
);

create index teams_org_idx on public.teams (org_id);

comment on table public.teams is
  'The spec is explicit: do not hard-code the team list. Teams can be created, '
  'renamed, archived and restored as data.';

-- ---------------------------------------------------------------------------
-- team_members — a user in zero, one, or many teams
-- ---------------------------------------------------------------------------

create table public.team_members (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  team_role  public.team_role not null default 'member',
  joined_at  timestamptz not null default now(),
  removed_at timestamptz,
  constraint team_members_unique_user unique (team_id, user_id)
);

create index team_members_user_idx on public.team_members (user_id);
create index team_members_team_idx on public.team_members (team_id);

-- ---------------------------------------------------------------------------
-- permissions catalog
-- ---------------------------------------------------------------------------

create table public.permissions (
  key         text primary key,
  description text not null,
  -- A hidden permission is never listed to a user who does not hold it: no greyed-out
  -- control, no org-wide setting to discover. This is what makes the Read Aloud
  -- capability invisible rather than merely disabled.
  hidden      boolean not null default false
);

create table public.role_permissions (
  role           public.org_role not null,
  permission_key text not null references public.permissions (key),
  primary key (role, permission_key)
);

comment on table public.role_permissions is
  'Default grants per role. Team Leader deliberately has no defaults — a Team Leader '
  'receives only the permissions specifically granted to them in member_permissions.';

create table public.member_permissions (
  org_member_id  uuid not null references public.org_members (id) on delete cascade,
  permission_key text not null references public.permissions (key),
  granted        boolean not null,
  granted_by     uuid references public.profiles (id),
  granted_at     timestamptz not null default now(),
  primary key (org_member_id, permission_key)
);

comment on table public.member_permissions is
  'Per-user grant or revoke. Overrides the role default in both directions.';

-- ---------------------------------------------------------------------------
-- app_config — server-side bootstrap values
-- ---------------------------------------------------------------------------

create table public.app_config (
  key   text primary key,
  value text not null
);

comment on table public.app_config is
  'Server-side only. Holds the designated Primary Admin email so the bootstrap needs '
  'no client flag, no dashboard click, and no hard-coded UUID. RLS grants no access '
  'to any application role — only SECURITY DEFINER functions read it.';

-- ---------------------------------------------------------------------------
-- audit_log — append-only
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id             bigint generated always as identity primary key,
  org_id         uuid references public.organizations (id),
  actor_user_id  uuid references public.profiles (id),
  action         text not null,
  target_type    text,
  target_id      uuid,
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create index audit_log_org_time_idx on public.audit_log (org_id, created_at desc);
