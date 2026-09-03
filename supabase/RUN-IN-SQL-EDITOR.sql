-- =============================================================================
-- ROBOTS HELPER — DATABASE
-- COMPLETE SCHEMA — paste this whole file into the Supabase SQL Editor and Run.
-- Safe to run on a fresh project. GENERATED — edit supabase/migrations/ instead.
--
-- AFTER RUNNING:
--   1. Run supabase/verify.sql. Every row must say PASS.
--   2. Set the Primary Admin email (see the seed section).
-- =============================================================================


-- =============================================================================
-- SOURCE: supabase/migrations/20260825000100_enums_and_core_tables.sql
-- =============================================================================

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



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000200_helper_functions.sql
-- =============================================================================

-- Robots Helper — Module 1, Phase 2
-- 02. Authorization helper functions.
--
-- Every one of these is SECURITY DEFINER. That is not incidental: an RLS policy on
-- org_members that queries org_members directly recurses infinitely, which is the
-- classic Supabase trap. A SECURITY DEFINER function runs as its owner and therefore
-- reads the table without re-entering the policy.
--
-- Consequence to respect: never enable FORCE ROW LEVEL SECURITY on these tables, or
-- the owner stops bypassing RLS and the recursion comes back.
--
-- Every function pins search_path so it cannot be hijacked by a caller-set path.

-- ---------------------------------------------------------------------------
-- is_org_member — active membership only
-- ---------------------------------------------------------------------------
-- "Disabled means actually locked out" starts here. A suspended or invited member
-- is not an org member for the purposes of reading data, even with a valid session.

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- current_org_role
-- ---------------------------------------------------------------------------

create or replace function public.current_org_role(p_org_id uuid)
returns public.org_role
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.role
  from public.org_members m
  where m.org_id = p_org_id
    and m.user_id = auth.uid()
    and m.status = 'active'
    and m.removed_at is null
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- current_org_id — the caller's active organization
-- ---------------------------------------------------------------------------

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.org_id
  from public.org_members m
  where m.user_id = auth.uid()
    and m.status = 'active'
    and m.removed_at is null
  order by m.joined_at
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- shares_active_org — may the caller see this person at all?
-- ---------------------------------------------------------------------------

create or replace function public.shares_active_org(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.org_members me
    join public.org_members them on them.org_id = me.org_id
    where me.user_id = auth.uid()
      and me.status = 'active'
      and me.removed_at is null
      and them.user_id = p_user_id
      and them.status = 'active'
      and them.removed_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- team_org_id / member_org_id — resolve a parent org for RLS on child tables
-- ---------------------------------------------------------------------------

create or replace function public.team_org_id(p_team_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select t.org_id from public.teams t where t.id = p_team_id;
$$;

create or replace function public.member_org_id(p_org_member_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.org_id from public.org_members m where m.id = p_org_member_id;
$$;

-- ---------------------------------------------------------------------------
-- has_permission — the single source of truth for "may I?"
-- ---------------------------------------------------------------------------
-- Resolution order:
--   1. a per-member override in member_permissions (grants OR revokes), else
--   2. the role default in role_permissions, else
--   3. false.
-- Denies for anyone who is not an active member, whatever their role once was.

create or replace function public.has_permission(p_org_id uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select m.id, m.role
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
    limit 1
  ),
  override as (
    select mp.granted
    from public.member_permissions mp
    join me on me.id = mp.org_member_id
    where mp.permission_key = p_key
    limit 1
  ),
  role_default as (
    select true as granted
    from public.role_permissions rp
    join me on rp.role = me.role
    where rp.permission_key = p_key
    limit 1
  )
  select coalesce(
    (select granted from override),
    (select granted from role_default),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- current_permissions — only what the caller actually holds
-- ---------------------------------------------------------------------------
-- Returns held keys and nothing else. A permission the caller does not hold is
-- absent from the result rather than present-and-false, so the interface has
-- nothing to render as a disabled control.

create or replace function public.current_permissions(p_org_id uuid)
returns setof text
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select m.id, m.role
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
    limit 1
  ),
  role_defaults as (
    select rp.permission_key
    from public.role_permissions rp
    join me on rp.role = me.role
  ),
  overrides as (
    select mp.permission_key, mp.granted
    from public.member_permissions mp
    join me on me.id = mp.org_member_id
  )
  select p.key
  from public.permissions p
  where coalesce(
    (select o.granted from overrides o where o.permission_key = p.key),
    (select true from role_defaults d where d.permission_key = p.key),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- holds_permission_anywhere / permission_is_visible
-- ---------------------------------------------------------------------------
-- Used by the RLS policy on the permissions catalog itself. Without this, a
-- hidden capability would still be discoverable by reading the catalog table.

create or replace function public.holds_permission_anywhere(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.org_members m
    where m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
      and public.has_permission(m.org_id, p_key)
  );
$$;

create or replace function public.permission_is_visible(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select coalesce(
    (
      select (not p.hidden) or public.holds_permission_anywhere(p.key)
      from public.permissions p
      where p.key = p_key
    ),
    false
  );
$$;



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000300_primary_admin_protection.sql
-- =============================================================================

-- Robots Helper — Module 1, Phase 2
-- 03. Primary Admin protection, transfer of control, and the audit writer.
--
-- This is the migration that makes "the Primary Admin cannot be removed, demoted, or
-- disabled by anyone else" a fact rather than a hidden button. The trigger fires no
-- matter who calls it: the application, a raw PostgREST call with an Administrator's
-- own token, or a SQL statement.

-- ---------------------------------------------------------------------------
-- Break-glass flag
-- ---------------------------------------------------------------------------
-- The only sanctioned way past the guard. transfer_primary_admin() sets it with
-- SET LOCAL, so it lives for one transaction and cannot leak into another session.
-- Nothing reachable from the application can set it.

create or replace function public.primary_admin_change_allowed()
returns boolean
language sql
stable
set search_path = public, pg_catalog
as $$
  select coalesce(current_setting('rh.allow_primary_admin_change', true), 'off') = 'on';
$$;

-- ---------------------------------------------------------------------------
-- The guard
-- ---------------------------------------------------------------------------

create or replace function public.protect_primary_admin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
begin
  -- Only the Primary Admin's own row is protected. Everyone else is governed by RLS.
  if old.role <> 'primary_admin' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- The sanctioned transfer path.
  if public.primary_admin_change_allowed() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- The Primary Admin membership is never deleted, by anyone, including themselves.
  -- Control is handed over with transfer_primary_admin(), which leaves the row intact.
  if tg_op = 'DELETE' then
    raise exception
      'The Primary Admin membership cannot be deleted. Use transfer_primary_admin() to hand over control.'
      using errcode = '42501';
  end if;

  -- Deliberately strict: a null actor (service-role key, SQL editor, cron) is refused
  -- too. The plan requires this to hold "from anywhere", and a break-glass path already
  -- exists above for the cases that legitimately need it.
  if v_actor is null or v_actor <> old.user_id then
    raise exception
      'Only the Primary Admin may modify the Primary Admin membership.'
      using errcode = '42501';
  end if;

  -- Even the Primary Admin may not quietly demote or disable themselves; that would
  -- leave the organization with no owner. Transfer first.
  if new.role <> old.role then
    raise exception
      'The Primary Admin cannot change their own role directly. Use transfer_primary_admin().'
      using errcode = '42501';
  end if;

  if new.status <> 'active' or new.disabled_at is not null or new.removed_at is not null then
    raise exception
      'The Primary Admin cannot be suspended, disabled, or removed while they hold the role.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger org_members_protect_primary_admin
  before update or delete on public.org_members
  for each row
  execute function public.protect_primary_admin();

-- ---------------------------------------------------------------------------
-- Append-only audit writer
-- ---------------------------------------------------------------------------
-- Insert privilege on audit_log is revoked from application roles in migration 04.
-- This function is the only way in, which is what keeps the log honest.

create or replace function public.log_audit(
  p_org_id      uuid,
  p_action      text,
  p_target_type text default null,
  p_target_id   uuid default null,
  p_metadata    jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  -- A signed-in caller may only write entries against an organization they are an
  -- active member of. Without this, any authenticated user could inject entries into
  -- any organization's log — the function is SECURITY DEFINER, so it bypasses the
  -- table's RLS and nothing else would stop them.
  if auth.uid() is not null and not public.is_org_member(p_org_id) then
    raise exception 'Cannot write an audit entry for an organization you are not an active member of.'
      using errcode = '42501';
  end if;

  -- actor_user_id is taken from the session, never from an argument, so an entry
  -- cannot be attributed to someone else.
  insert into public.audit_log (org_id, actor_user_id, action, target_type, target_id, metadata)
  values (p_org_id, auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- transfer_primary_admin — the single explicit path for handing over control
-- ---------------------------------------------------------------------------

create or replace function public.transfer_primary_admin(p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor    uuid := auth.uid();
  v_org_id   uuid;
  v_target   public.org_members%rowtype;
begin
  if v_actor is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  -- The caller must be a sitting, active Primary Admin.
  select m.org_id into v_org_id
  from public.org_members m
  where m.user_id = v_actor
    and m.role = 'primary_admin'
    and m.status = 'active'
    and m.removed_at is null
  limit 1;

  if v_org_id is null then
    raise exception 'Only the sitting Primary Admin may transfer control.' using errcode = '42501';
  end if;

  if p_target_user_id = v_actor then
    raise exception 'You already hold the Primary Admin role.' using errcode = '22023';
  end if;

  -- The recipient must already be an active member of the same organization.
  select * into v_target
  from public.org_members
  where org_id = v_org_id
    and user_id = p_target_user_id
    and status = 'active'
    and removed_at is null;

  if v_target.id is null then
    raise exception 'The intended recipient is not an active member of this organization.'
      using errcode = '22023';
  end if;

  -- Lift the guard for this transaction only.
  perform set_config('rh.allow_primary_admin_change', 'on', true);

  -- Demote first: the partial unique index permits only one Primary Admin at a time.
  update public.org_members
  set role = 'administrator'
  where org_id = v_org_id and user_id = v_actor;

  update public.org_members
  set role = 'primary_admin'
  where id = v_target.id;

  perform public.log_audit(
    v_org_id,
    'primary_admin.transferred',
    'org_member',
    v_target.id,
    jsonb_build_object('from_user_id', v_actor, 'to_user_id', p_target_user_id)
  );

  perform set_config('rh.allow_primary_admin_change', 'off', true);
end;
$$;

comment on function public.transfer_primary_admin(uuid) is
  'The only way the Primary Admin role moves. Callable solely by the sitting Primary '
  'Admin, and only to an existing active member.';



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000400_rls_and_grants.sql
-- =============================================================================

-- Robots Helper — Module 1, Phase 2
-- 04. Row Level Security on every table, and privilege grants.
--
-- Two rules drive this file:
--   * RLS is enabled on every table without exception. A table with RLS off is a
--     data leak waiting for someone to call the API directly.
--   * No hard deletes of business records. DELETE is revoked from application roles;
--     removal sets removed_at / archived_at, so history survives a member leaving.

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

alter table public.organizations      enable row level security;
alter table public.profiles           enable row level security;
alter table public.org_members        enable row level security;
alter table public.teams              enable row level security;
alter table public.team_members       enable row level security;
alter table public.permissions        enable row level security;
alter table public.role_permissions   enable row level security;
alter table public.member_permissions enable row level security;
alter table public.app_config         enable row level security;
alter table public.audit_log          enable row level security;

-- Note: FORCE ROW LEVEL SECURITY is deliberately NOT set. The SECURITY DEFINER helper
-- functions rely on the owner bypassing RLS; forcing it reintroduces policy recursion.

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------

create policy organizations_select_own
  on public.organizations for select
  to authenticated
  using (public.is_org_member(id));

create policy organizations_update_admin
  on public.organizations for update
  to authenticated
  using (public.has_permission(id, 'org.manage_settings'))
  with check (public.has_permission(id, 'org.manage_settings'));

-- No insert policy: organizations are created by migration or by a service-role task.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create policy profiles_select_self_or_colleague
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.shares_active_org(id));

create policy profiles_update_self
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- RLS cannot restrict WHICH columns are written, so column-level grants do it.
-- Without this, a user could edit their own profiles.email and desync it from the
-- verified address in auth.users — the same address the Primary Admin bootstrap
-- matches against.
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, last_seen_at) on public.profiles to authenticated;

-- No insert policy: profiles are created solely by the handle_new_user trigger.

-- ---------------------------------------------------------------------------
-- org_members
-- ---------------------------------------------------------------------------
-- Reading membership requires being an active member of that same organization.
-- This single policy is what makes cross-organization isolation true: a member of
-- Org A calling the API for Org B's rows receives zero rows, not an error.

create policy org_members_select_same_org
  on public.org_members for select
  to authenticated
  using (public.is_org_member(org_id));

create policy org_members_insert_with_permission
  on public.org_members for insert
  to authenticated
  with check (public.has_permission(org_id, 'members.invite'));

create policy org_members_update_with_permission
  on public.org_members for update
  to authenticated
  using (
    public.has_permission(org_id, 'members.change_role')
    or public.has_permission(org_id, 'members.suspend')
    or public.has_permission(org_id, 'members.remove')
  )
  with check (
    public.has_permission(org_id, 'members.change_role')
    or public.has_permission(org_id, 'members.suspend')
    or public.has_permission(org_id, 'members.remove')
  );

-- The Primary Admin's row is additionally protected by the trigger in migration 03,
-- which runs after this policy admits the statement and rejects it regardless.

-- ---------------------------------------------------------------------------
-- teams
-- ---------------------------------------------------------------------------

create policy teams_select_same_org
  on public.teams for select
  to authenticated
  using (public.is_org_member(org_id));

create policy teams_insert_with_permission
  on public.teams for insert
  to authenticated
  with check (public.has_permission(org_id, 'teams.create'));

create policy teams_update_with_permission
  on public.teams for update
  to authenticated
  using (
    public.has_permission(org_id, 'teams.rename')
    or public.has_permission(org_id, 'teams.archive')
  )
  with check (
    public.has_permission(org_id, 'teams.rename')
    or public.has_permission(org_id, 'teams.archive')
  );

-- ---------------------------------------------------------------------------
-- team_members
-- ---------------------------------------------------------------------------

create policy team_members_select_same_org
  on public.team_members for select
  to authenticated
  using (public.is_org_member(public.team_org_id(team_id)));

create policy team_members_insert_with_permission
  on public.team_members for insert
  to authenticated
  with check (public.has_permission(public.team_org_id(team_id), 'teams.manage_members'));

create policy team_members_update_with_permission
  on public.team_members for update
  to authenticated
  using (public.has_permission(public.team_org_id(team_id), 'teams.manage_members'))
  with check (public.has_permission(public.team_org_id(team_id), 'teams.manage_members'));

-- ---------------------------------------------------------------------------
-- permissions catalog
-- ---------------------------------------------------------------------------
-- A hidden permission is invisible to anyone who does not hold it. Not greyed out,
-- not listed as false — absent. There is nothing in the catalog to discover.

create policy permissions_select_visible
  on public.permissions for select
  to authenticated
  using ((not hidden) or public.holds_permission_anywhere(key));

create policy role_permissions_select_visible
  on public.role_permissions for select
  to authenticated
  using (public.permission_is_visible(permission_key));

-- ---------------------------------------------------------------------------
-- member_permissions
-- ---------------------------------------------------------------------------

create policy member_permissions_select_self_or_admin
  on public.member_permissions for select
  to authenticated
  using (
    public.permission_is_visible(permission_key)
    and (
      exists (
        select 1 from public.org_members m
        where m.id = org_member_id and m.user_id = auth.uid()
      )
      or public.has_permission(public.member_org_id(org_member_id), 'members.change_role')
    )
  );

create policy member_permissions_write_with_permission
  on public.member_permissions for insert
  to authenticated
  with check (public.has_permission(public.member_org_id(org_member_id), 'members.change_role'));

create policy member_permissions_update_with_permission
  on public.member_permissions for update
  to authenticated
  using (public.has_permission(public.member_org_id(org_member_id), 'members.change_role'))
  with check (public.has_permission(public.member_org_id(org_member_id), 'members.change_role'));

-- ---------------------------------------------------------------------------
-- app_config — no policies at all
-- ---------------------------------------------------------------------------
-- RLS is on and no policy exists, so every application role reads zero rows. Only
-- SECURITY DEFINER functions (handle_new_user) can see the Primary Admin email.

-- ---------------------------------------------------------------------------
-- audit_log
-- ---------------------------------------------------------------------------

create policy audit_log_select_with_permission
  on public.audit_log for select
  to authenticated
  using (public.has_permission(org_id, 'org.view_audit_log'));

-- No insert policy: writes go through log_audit() only.

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
-- Rule 4: no hard deletes of business records. Revoking the privilege means a DELETE
-- fails even if a future policy were written by mistake.

revoke delete on
  public.organizations,
  public.profiles,
  public.org_members,
  public.teams,
  public.team_members,
  public.permissions,
  public.role_permissions,
  public.member_permissions,
  public.app_config,
  public.audit_log
from anon, authenticated;

-- The audit log is append-only, and appends happen only through log_audit().
revoke insert, update on public.audit_log from anon, authenticated;

-- The catalog is reference data maintained by migrations, not by users.
revoke insert, update on public.permissions, public.role_permissions from anon, authenticated;

-- Nothing anonymous reaches business data. Sign-in is handled entirely by Supabase Auth.
revoke all on
  public.organizations,
  public.profiles,
  public.org_members,
  public.teams,
  public.team_members,
  public.permissions,
  public.role_permissions,
  public.member_permissions,
  public.app_config,
  public.audit_log
from anon;

-- app_config is server-side only.
revoke all on public.app_config from authenticated;

-- Function privileges.
--
-- Postgres grants EXECUTE on every new function to PUBLIC by default, and PUBLIC
-- includes both anon and authenticated. Revoking from those two roles by name leaves
-- the PUBLIC grant in place and changes nothing — the revoke has to name PUBLIC.
-- So: take everything away first, then hand back exactly what the app needs.

revoke execute on function
  public.is_org_member(uuid),
  public.current_org_role(uuid),
  public.current_org_id(),
  public.shares_active_org(uuid),
  public.team_org_id(uuid),
  public.member_org_id(uuid),
  public.has_permission(uuid, text),
  public.current_permissions(uuid),
  public.holds_permission_anywhere(text),
  public.permission_is_visible(text),
  public.transfer_primary_admin(uuid),
  public.log_audit(uuid, text, text, uuid, jsonb),
  public.primary_admin_change_allowed(),
  public.protect_primary_admin()
from public;

-- Safe for a signed-in user: each one answers only about the caller, and each is
-- SECURITY DEFINER so it must never be reachable by anon.
grant execute on function
  public.is_org_member(uuid),
  public.current_org_role(uuid),
  public.current_org_id(),
  public.shares_active_org(uuid),
  public.team_org_id(uuid),
  public.member_org_id(uuid),
  public.has_permission(uuid, text),
  public.current_permissions(uuid),
  public.holds_permission_anywhere(text),
  public.permission_is_visible(text),
  public.transfer_primary_admin(uuid),
  public.log_audit(uuid, text, text, uuid, jsonb)
to authenticated;

-- primary_admin_change_allowed() and protect_primary_admin() are deliberately granted
-- to nobody. They are the guard's internals, reached only by the trigger itself.
--
-- log_audit() in particular must not stay reachable by anon: its membership check is
-- skipped for a null auth.uid() so that server-side triggers can write, which would
-- otherwise let an unauthenticated caller inject entries into any organization's log.



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000500_auth_user_trigger.sql
-- =============================================================================

-- Robots Helper — Module 1, Phase 2
-- 05. One identity per person, and the Primary Admin bootstrap.
--
-- Two jobs, both server-side, both out of reach of any client:
--   1. Create exactly one profile row per auth user, whichever way they signed in.
--   2. If the new user's VERIFIED email matches the designated Primary Admin address
--      in app_config, seed their org_members row as primary_admin.
--
-- No client flag. No dashboard click. No hard-coded UUID.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_admin_email text;
  v_org_id      uuid;
begin
  -- One profile per auth user. ON CONFLICT matters because this function also runs
  -- on email verification, when the profile already exists.
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    ),
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    )
  )
  on conflict (id) do update
    set email      = excluded.email,
        -- Never overwrite something the user has already set with an OAuth default.
        full_name  = coalesce(public.profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);

  -- An unverified email proves nothing about who owns it, so it can never bootstrap
  -- an administrator. The UPDATE trigger below re-runs this once verification lands.
  if new.email_confirmed_at is null then
    return new;
  end if;

  select value into v_admin_email
  from public.app_config
  where key = 'primary_admin_email';

  if v_admin_email is null
     or v_admin_email = ''
     or lower(new.email) is distinct from lower(v_admin_email) then
    return new;
  end if;

  select id into v_org_id
  from public.organizations
  where slug = 'robots-helper';

  if v_org_id is null then
    return new;
  end if;

  -- Guarded twice over: the unique(org_id, user_id) constraint and the partial unique
  -- index that permits only one Primary Admin. If either fires, the sign-in still
  -- succeeds — bootstrapping is a convenience, never a reason to fail authentication.
  begin
    insert into public.org_members (org_id, user_id, role, status)
    values (v_org_id, new.id, 'primary_admin', 'active');

    perform public.log_audit(
      v_org_id,
      'primary_admin.seeded',
      'org_member',
      null,
      jsonb_build_object('user_id', new.id, 'email', new.email)
    );
  exception
    when unique_violation then
      null;
  end;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Email/password sign-ups arrive unverified, so the bootstrap cannot run at insert
-- time. This fires the moment the address is confirmed.
create trigger on_auth_user_verified
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_new_user();

-- Nothing calls this but the two triggers above. Revoked from PUBLIC (which is what
-- actually holds the default EXECUTE grant), not from anon/authenticated by name.
revoke execute on function public.handle_new_user() from public;

comment on function public.handle_new_user() is
  'Runs on sign-up and on email verification. Creates one profile per auth user and '
  'seeds the Primary Admin when the verified email matches app_config.';



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000600_seed_catalog_and_org.sql
-- =============================================================================

-- Robots Helper — Module 1, Phase 2
-- 06. Reference data: the permission catalog, role defaults, the organization,
--     the five teams, and the Primary Admin bootstrap address.
--
-- Idempotent throughout, so re-running it is safe.

-- ---------------------------------------------------------------------------
-- Permission catalog
-- ---------------------------------------------------------------------------

insert into public.permissions (key, description, hidden) values
  ('org.manage_settings',       'Change organization name, settings, and defaults',        false),
  ('org.view_audit_log',        'Read the audit log of privileged actions',                false),
  ('members.invite',            'Invite a new person into the organization',               false),
  ('members.change_role',       'Change a member''s role or per-member permissions',       false),
  ('members.suspend',           'Suspend or re-enable a member''s account',                false),
  ('members.remove',            'Remove a member from the organization',                   false),
  ('teams.create',              'Create a new team',                                       false),
  ('teams.rename',              'Rename an existing team',                                 false),
  ('teams.archive',             'Archive or restore a team',                               false),
  ('teams.manage_members',      'Add or remove people from a team',                        false),
  ('security.mfa_required',     'This role is required to enrol in two-factor authentication', false),
  -- Hidden: never listed to anyone who does not hold it. No greyed-out control,
  -- no org-wide setting to find. Module 1 builds the permission, not the feature.
  ('accessibility.read_aloud',  'Use the Read Aloud (text-to-speech) capability',          true)
on conflict (key) do update
  set description = excluded.description,
      hidden      = excluded.hidden;

-- ---------------------------------------------------------------------------
-- Role defaults
-- ---------------------------------------------------------------------------
-- Primary Admin: everything, including the hidden Read Aloud capability.
insert into public.role_permissions (role, permission_key)
select 'primary_admin', key from public.permissions
on conflict do nothing;

-- Administrator: full day-to-day management, but NOT organization settings and NOT
-- the hidden capability. An Administrator is powerful, not equivalent to the owner.
insert into public.role_permissions (role, permission_key) values
  ('administrator', 'org.view_audit_log'),
  ('administrator', 'members.invite'),
  ('administrator', 'members.change_role'),
  ('administrator', 'members.suspend'),
  ('administrator', 'members.remove'),
  ('administrator', 'teams.create'),
  ('administrator', 'teams.rename'),
  ('administrator', 'teams.archive'),
  ('administrator', 'teams.manage_members'),
  ('administrator', 'security.mfa_required')
on conflict do nothing;

-- Team Leader and Team Member: deliberately NO defaults.
-- The spec requires that a Team Leader receives only the permissions specifically
-- granted to them, so every capability they have arrives through member_permissions.
-- Reading their own org, teams and colleagues is handled by RLS, not by a permission.

-- ---------------------------------------------------------------------------
-- The organization
-- ---------------------------------------------------------------------------

insert into public.organizations (name, slug)
values ('Robots Helper', 'robots-helper')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Teams (Section 1 of the specification)
-- ---------------------------------------------------------------------------
-- Stored as data, exactly as the spec requires: creatable, renameable, archivable,
-- restorable. Nothing in the application hard-codes this list.

insert into public.teams (org_id, name, slug, description)
select o.id, t.name, t.slug, t.description
from public.organizations o
cross join (values
  ('Social Media Video Creation',    'social-media-video-creation',    null),
  ('Social Media Posting',           'social-media-posting',           null),
  ('Solar Appointment Setting',      'solar-appointment-setting',      null),
  ('Contractor Appointment Setting', 'contractor-appointment-setting', null),
  ('Construction Matchmaking',       'construction-matchmaking',
     'Final name may change later — rename in place, do not recreate.')
) as t(name, slug, description)
where o.slug = 'robots-helper'
on conflict (org_id, slug) do nothing;

-- ---------------------------------------------------------------------------
-- Primary Admin bootstrap address
-- ---------------------------------------------------------------------------
-- >>> REPLACE THIS VALUE with Horace's real sign-in address before he signs in. <<<
--
-- Until it is replaced, no one is bootstrapped as Primary Admin — the trigger simply
-- finds no match. That is the safe failure: nobody gets the role by accident.
--
-- Matching is case-insensitive and requires a VERIFIED email.

insert into public.app_config (key, value)
values ('primary_admin_email', 'REPLACE_WITH_HORACE_EMAIL@example.com')
on conflict (key) do nothing;

-- To change it later:
--   update public.app_config set value = 'horace@company.com' where key = 'primary_admin_email';



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000700_revoke_anon_execute.sql
-- =============================================================================

  -- Robots Helper — Module 1, Phase 3 fix
  -- 07. Close the anonymous execute hole on SECURITY DEFINER functions.
  --
  -- WHY THIS EXISTS
  --
  -- Migration 04 revoked EXECUTE from PUBLIC, on the reasoning that PUBLIC is where
  -- Postgres puts the default grant. That is true for a stock Postgres database, but
  -- Supabase additionally runs ALTER DEFAULT PRIVILEGES to grant EXECUTE on every new
  -- function to anon, authenticated and service_role BY NAME. Revoking from PUBLIC does
  -- not touch a grant held directly by anon.
  --
  -- The result was that log_audit() — SECURITY DEFINER, and therefore bypassing the
  -- audit table's RLS — stayed callable by an unauthenticated caller holding nothing but
  -- the publishable key. Its membership check is deliberately skipped when auth.uid() is
  -- null so that server-side triggers can write, so anon calls sailed straight through.
  --
  -- Proven, not assumed: a Phase 3 test called the RPC with the publishable key and got
  -- HTTP 204 with a row written. After this migration the same call is refused.

  revoke execute on function
    public.is_org_member(uuid),
    public.current_org_role(uuid),
    public.current_org_id(),
    public.shares_active_org(uuid),
    public.team_org_id(uuid),
    public.member_org_id(uuid),
    public.has_permission(uuid, text),
    public.current_permissions(uuid),
    public.holds_permission_anywhere(text),
    public.permission_is_visible(text),
    public.transfer_primary_admin(uuid),
    public.log_audit(uuid, text, text, uuid, jsonb),
    public.primary_admin_change_allowed(),
    public.protect_primary_admin(),
    public.handle_new_user()
  from anon;

  -- The guard's internals are not part of anyone's surface, authenticated included.
  revoke execute on function
    public.primary_admin_change_allowed(),
    public.protect_primary_admin(),
    public.handle_new_user()
  from authenticated;

  -- Belt and braces for anything added later: stop granting function EXECUTE to anon by
  -- default. New functions must be granted deliberately rather than inheriting access.
  alter default privileges in schema public revoke execute on functions from anon;

  -- Remove the rows written while proving the hole existed. Named explicitly rather than
  -- matched on "actor is null", because legitimate server-side entries (the Primary Admin
  -- bootstrap) also have a null actor and must survive.
  delete from public.audit_log
  where action in ('probe.anon.write', 'forged.by.anon', 'forged.cross.org', 'forged.direct.insert');



-- =============================================================================
-- SOURCE: supabase/migrations/20260825000800_my_membership_status.sql
-- =============================================================================

-- Robots Helper — Module 1, Phase 4
-- 08. Let a caller learn their OWN membership status, and nobody else's.
--
-- THE PROBLEM THIS SOLVES
--
-- RLS hides three very different situations identically: never invited, invited but not
-- accepted, and suspended. All three read zero rows, which is correct for data access.
-- But a person staring at a blocked screen deserves to be told which one applies, rather
-- than a generic "no access" that gives them nothing to act on.
--
-- WHY IT IS SAFE
--
-- It takes NO arguments. The row is selected by auth.uid(), so a caller can only ever
-- learn about themselves — there is no parameter to point at someone else. It returns a
-- status and nothing more: no organization, no role, no name. And it returns null for an
-- anonymous caller, who has no row to ask about.

create or replace function public.my_membership_status()
returns public.member_status
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.status
  from public.org_members m
  where m.user_id = auth.uid()
    and m.removed_at is null
  order by m.joined_at
  limit 1;
$$;

revoke execute on function public.my_membership_status() from public, anon;
grant execute on function public.my_membership_status() to authenticated;

comment on function public.my_membership_status() is
  'Returns the CALLING user''s own membership status, or null. Takes no arguments by '
  'design: there is no way to ask about another person.';



-- =============================================================================
-- SOURCE: supabase/migrations/20260826000100_member_column_permissions.sql
-- =============================================================================

-- Robots Helper — security fix, found while building on top of the tested surface.
-- 09. Column-level permission enforcement on org_members.
--
-- THE VULNERABILITY
--
-- The RLS policy org_members_update_with_permission grants UPDATE on the WHOLE ROW if
-- the caller holds ANY ONE of members.change_role / members.suspend / members.remove.
-- It does not check which permission is needed for which column. Proven directly: a
-- member holding only members.suspend successfully changed another member's role to
-- 'administrator' in the same UPDATE call.
--
-- The INSERT policy has the same shape: org_members_insert_with_permission checks only
-- members.invite, with no check on what role is being inserted. Proven directly: a
-- member holding only members.invite inserted a brand-new row with role='administrator'
-- — "invite" quietly doubling as "create an Administrator".
--
-- Both are the same mistake as the log_audit() anon-execute hole from Phase 3: a
-- permission was checked coarsely where the actual boundary needed to be per-column.
--
-- THE FIX
--
-- RLS stays as the first, coarse gate — you need at least one of the three permissions
-- to touch the row at all. This trigger is the second, fine-grained gate: each column
-- family requires its own specific permission, checked independently of what unlocked
-- the statement in the first place.
--
-- A null actor is server-role tooling (the secret key), which already bypasses RLS
-- entirely elsewhere in this schema — seeding scripts, the dev purge helper, and
-- transfer_primary_admin()'s own internal updates all rely on that trust. Extending it
-- here, rather than special-casing each caller, keeps the trigger from surprising
-- anything that already depends on the service role being trusted.

create or replace function public.enforce_member_column_permissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    -- Identity and provenance are never mutable via UPDATE, for anyone, including
    -- service-role tooling. Moving a row to a different org or reassigning it to a
    -- different user is not a permission question — it is corruption. That needs a
    -- delete and a fresh insert, not an update.
    if new.org_id <> old.org_id or new.user_id <> old.user_id or new.joined_at <> old.joined_at then
      raise exception
        'org_id, user_id and joined_at cannot be changed on an existing membership row.'
        using errcode = '42501';
    end if;
  end if;

  if v_actor is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- members.invite lets you add an ordinary member. Minting anything other than
    -- team_member also requires members.change_role — otherwise "invite" doubles as
    -- "create an Administrator".
    if new.role <> 'team_member' and not public.has_permission(new.org_id, 'members.change_role') then
      raise exception
        'Inviting a member with a role other than Team Member also requires members.change_role.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- tg_op = 'UPDATE' from here. Each column family checked independently — a caller
  -- can hold exactly one of these three permissions and nothing more.
  if new.role <> old.role and not public.has_permission(old.org_id, 'members.change_role') then
    raise exception 'Changing role requires the members.change_role permission.'
      using errcode = '42501';
  end if;

  if (new.status is distinct from old.status or new.disabled_at is distinct from old.disabled_at)
     and not public.has_permission(old.org_id, 'members.suspend') then
    raise exception 'Changing status or disabled_at requires the members.suspend permission.'
      using errcode = '42501';
  end if;

  if new.removed_at is distinct from old.removed_at
     and not public.has_permission(old.org_id, 'members.remove') then
    raise exception 'Changing removed_at requires the members.remove permission.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_member_column_permissions() from public, anon, authenticated;

drop trigger if exists org_members_enforce_column_permissions on public.org_members;
create trigger org_members_enforce_column_permissions
  before insert or update on public.org_members
  for each row
  execute function public.enforce_member_column_permissions();

comment on function public.enforce_member_column_permissions() is
  'Column-level permission enforcement on org_members, layered on top of the coarser '
  'RLS policy. Fixes: a caller holding only one of members.change_role/suspend/remove '
  'could otherwise change any column via the same UPDATE, and members.invite alone '
  'could mint a row with any role, including administrator.';



-- =============================================================================
-- SOURCE: supabase/migrations/20260826000200_manage_member_visibility.sql
-- =============================================================================

-- Robots Helper — Module 2 preview finding.
-- 10. Let someone who can act on a member also see who that member is.
--
-- THE PROBLEM
--
-- profiles_select_self_or_colleague only reveals a colleague's profile via
-- shares_active_org(), which requires BOTH people to hold status = 'active'. That is the
-- right rule for ordinary peer visibility — you should not see the profile of someone
-- suspended or who has left. But it also blinds an Administrator managing that exact
-- person: their org_members row is visible (name and email are not), so a member list
-- shows a suspended or invited row with no name attached to it.
--
-- THE FIX — additive only, cannot regress anything already tested
--
-- A second, narrower path to the same SELECT policy: visible if the caller holds ANY
-- administrative permission over members in that organization (change_role, suspend,
-- remove, or invite), regardless of the target's status. This only ADDS visibility on
-- top of the existing rule — nobody who could see a profile before loses that, and
-- cross-organization isolation is untouched because the join is scoped to a shared
-- org_id, same as shares_active_org itself.

create or replace function public.can_manage_member(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.org_members me
    join public.org_members them on them.org_id = me.org_id
    where me.user_id = auth.uid()
      and me.status = 'active'
      and me.removed_at is null
      and them.user_id = p_target_user_id
      and them.removed_at is null
      and (
        public.has_permission(me.org_id, 'members.change_role')
        or public.has_permission(me.org_id, 'members.suspend')
        or public.has_permission(me.org_id, 'members.remove')
        or public.has_permission(me.org_id, 'members.invite')
      )
  );
$$;

revoke execute on function public.can_manage_member(uuid) from public, anon;
grant execute on function public.can_manage_member(uuid) to authenticated;

drop policy if exists profiles_select_self_or_colleague on public.profiles;
create policy profiles_select_self_or_colleague
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.shares_active_org(id)
    or public.can_manage_member(id)
  );

comment on function public.can_manage_member(uuid) is
  'Widens profile visibility (never narrows it) so a member holding an administrative '
  'members.* permission can see who they are managing even when the target is '
  'suspended or invited, not just active.';



-- =============================================================================
-- SOURCE: supabase/migrations/20260902000100_dashboard_tables.sql
-- =============================================================================

-- Robots Helper — Module 2, Phase 1
-- 01. Dashboard data model: enums, tables, and the presence helper.
--
-- Every table here is read-only in Module 2. No insert/update/delete policy is
-- written for any of them — RLS with no matching policy denies the operation, which
-- is deliberate: nothing in this module writes, so nothing should be able to.
--
-- Each table is scoped to the module that will eventually own its write path, and a
-- comment says so, per MODULE-2-PLAN.md §14 ("what I will NOT build in Module 2").

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.notification_kind as enum (
  'client_booking',
  'message',
  'meeting_soon',
  'file',
  'follow_up'
);

create type public.presence_status as enum (
  'available',
  'in_a_meeting',
  'away',
  'offline'
);

-- ---------------------------------------------------------------------------
-- meetings + meeting_participants — Upcoming Meetings (spec §5)
-- ---------------------------------------------------------------------------
-- Presentation and data structure only. No Cal.com fields, no Jitsi room, no join
-- URL — those belong to the Cal.com and Jitsi modules named on the Later-Modules list.

create table public.meetings (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  title        text not null,
  client_name  text,
  company_name text,
  purpose      text,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  created_by   uuid references public.profiles (id),
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint meetings_ends_after_starts check (ends_at > starts_at)
);

comment on table public.meetings is
  'Dashboard preview data for Module 2. Cal.com scheduling and Jitsi rooms are a '
  'later module — this table has no columns for either.';

create index meetings_org_starts_idx on public.meetings (org_id, starts_at);

create table public.meeting_participants (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  primary key (meeting_id, user_id)
);

create index meeting_participants_user_idx on public.meeting_participants (user_id);

-- ---------------------------------------------------------------------------
-- client_bookings — New Client Bookings (spec §6)
-- ---------------------------------------------------------------------------
-- Exactly the four fields the spec approved for this card. Phone number and address
-- are deliberately absent from the schema, not merely hidden from the UI — the full
-- client record system is a later module.

create table public.client_bookings (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  client_name   text not null,
  company_name  text,
  reason        text,
  meeting_time  timestamptz not null,
  assigned_to   uuid references public.profiles (id),
  acknowledged_at timestamptz,
  created_at    timestamptz not null default now()
);

comment on table public.client_bookings is
  'Dashboard preview data for Module 2. The full client CRM is a later module; this '
  'table carries only the four fields approved for the Dashboard card.';

create index client_bookings_org_created_idx on public.client_bookings (org_id, created_at desc);

-- ---------------------------------------------------------------------------
-- conversations / conversation_participants / messages — Recent Chats (spec §7)
-- ---------------------------------------------------------------------------
-- Read-only in Module 2: no compose action, no realtime subscription, no /chats
-- interface. The Chat module owns writing to these tables.

create table public.conversations (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id),
  title          text,
  last_message_at timestamptz,
  created_at     timestamptz not null default now()
);

comment on table public.conversations is
  'Dashboard preview data for Module 2. The Chat module owns sending, reactions, '
  'and realtime delivery — none of that exists here.';

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  primary key (conversation_id, user_id)
);

create index conversation_participants_user_idx on public.conversation_participants (user_id);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id),
  body            text not null,
  created_at      timestamptz not null default now()
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);

-- ---------------------------------------------------------------------------
-- client_follow_ups — Active Client Follow-Ups (spec §8)
-- ---------------------------------------------------------------------------

create table public.client_follow_ups (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  client_name   text not null,
  company_name  text,
  label         text not null,
  due_on        date,
  owner_user_id uuid references public.profiles (id),
  completed_at  timestamptz,
  created_at    timestamptz not null default now()
);

comment on table public.client_follow_ups is
  'Dashboard preview data for Module 2. The complete follow-up system (assignment '
  'workflow, history, reminders) is a later module — this is read-only surfacing.';

create index client_follow_ups_org_due_idx
  on public.client_follow_ups (org_id, due_on)
  where completed_at is null;

-- ---------------------------------------------------------------------------
-- notifications — Unified Notifications (spec §11)
-- ---------------------------------------------------------------------------
-- Personal, not just org-scoped: a notification belongs to one user_id. This is the
-- table the Definition of Done's "cannot see another user's private Dashboard
-- information" test is written against.

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         public.notification_kind not null,
  title        text not null,
  related_type text,
  related_id   uuid,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);

comment on table public.notifications is
  'Dashboard preview data for Module 2. Delivery, push, email, and fan-out are the '
  'notification engine, a later module — rows here are seeded, not generated.';

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- presence_for — derived status, never stored, never set by hand (spec §10)
-- ---------------------------------------------------------------------------
-- "In a meeting" beats time-based staleness: an active meeting is checked first.
-- Thresholds are deliberately simple, per spec §4/§10 — a full real-time presence
-- system is a later module. This is the one place the rule lives, so that module
-- can replace the body without touching a single component.
--
-- Returns null for a user who does not share an active org with the caller, so this
-- cannot be used to enumerate presence for accounts the caller has no business
-- seeing.

create or replace function public.presence_for(p_user_id uuid)
returns public.presence_status
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select case
    when not (p_user_id = auth.uid() or public.shares_active_org(p_user_id)) then null

    when exists (
      select 1
      from public.meeting_participants mp
      join public.meetings m on m.id = mp.meeting_id
      where mp.user_id = p_user_id
        and m.cancelled_at is null
        and now() between m.starts_at and m.ends_at
    ) then 'in_a_meeting'::public.presence_status

    when exists (
      select 1 from public.profiles pr
      where pr.id = p_user_id and pr.last_seen_at >= now() - interval '5 minutes'
    ) then 'available'::public.presence_status

    when exists (
      select 1 from public.profiles pr
      where pr.id = p_user_id and pr.last_seen_at >= now() - interval '30 minutes'
    ) then 'away'::public.presence_status

    else 'offline'::public.presence_status
  end;
$$;



-- =============================================================================
-- SOURCE: supabase/migrations/20260902000200_dashboard_rls.sql
-- =============================================================================

-- Robots Helper — Module 2, Phase 1
-- 02. Row Level Security and grants for the Dashboard tables.
--
-- Same two rules as Module 1's migration 04:
--   * RLS is enabled on every table without exception.
--   * No writes: every insert/update/delete privilege is revoked from application
--     roles. Nothing in Module 2 has a write path, so nothing should have the
--     privilege to attempt one — belt and braces alongside the absent policies.

alter table public.meetings                 enable row level security;
alter table public.meeting_participants     enable row level security;
alter table public.client_bookings          enable row level security;
alter table public.conversations            enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                 enable row level security;
alter table public.client_follow_ups        enable row level security;
alter table public.notifications            enable row level security;

-- ---------------------------------------------------------------------------
-- meetings / meeting_participants
-- ---------------------------------------------------------------------------
-- Readable by any active member of the organization (so a team-wide meetings list
-- is possible later); the Dashboard's own "Upcoming Meetings" query additionally
-- filters to the caller's own participation in application code, per spec §19.

create policy meetings_select_same_org
  on public.meetings for select
  to authenticated
  using (public.is_org_member(org_id));

create policy meeting_participants_select_same_org
  on public.meeting_participants for select
  to authenticated
  using (
    exists (
      select 1 from public.meetings m
      where m.id = meeting_id and public.is_org_member(m.org_id)
    )
  );

-- ---------------------------------------------------------------------------
-- client_bookings
-- ---------------------------------------------------------------------------

create policy client_bookings_select_same_org
  on public.client_bookings for select
  to authenticated
  using (public.is_org_member(org_id));

-- ---------------------------------------------------------------------------
-- conversations / conversation_participants / messages
-- ---------------------------------------------------------------------------
-- A conversation and its messages are readable only by someone who is actually a
-- participant — org membership alone is not enough. This is stricter than the
-- other Dashboard tables on purpose: a chat preview is not org-wide the way a
-- meeting list is.

create policy conversations_select_participant
  on public.conversations for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = id and cp.user_id = auth.uid()
    )
  );

create policy conversation_participants_select_own_conversations
  on public.conversation_participants for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants me
      where me.conversation_id = conversation_id and me.user_id = auth.uid()
    )
  );

create policy messages_select_participant
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id and cp.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- client_follow_ups
-- ---------------------------------------------------------------------------

create policy client_follow_ups_select_same_org
  on public.client_follow_ups for select
  to authenticated
  using (public.is_org_member(org_id));

-- ---------------------------------------------------------------------------
-- notifications — personal, not just org-scoped
-- ---------------------------------------------------------------------------
-- The strictest policy in this file: a notification is readable only by the user
-- it belongs to. This is the row the cross-user isolation test in
-- tests/policy targets directly.

create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id));

-- ---------------------------------------------------------------------------
-- Privileges — read-only, no exceptions
-- ---------------------------------------------------------------------------

revoke insert, update, delete on
  public.meetings,
  public.meeting_participants,
  public.client_bookings,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.client_follow_ups,
  public.notifications
from anon, authenticated;

-- Nothing anonymous reaches Dashboard data. Sign-in is handled entirely by
-- Supabase Auth, same as every other business table.
revoke all on
  public.meetings,
  public.meeting_participants,
  public.client_bookings,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.client_follow_ups,
  public.notifications
from anon;

-- presence_for() is SECURITY DEFINER and answers only about a shared-org colleague
-- or the caller themself (enforced inside the function) — safe for any signed-in
-- user, and must never be reachable by anon.
revoke execute on function public.presence_for(uuid) from public;
grant execute on function public.presence_for(uuid) to authenticated;



-- =============================================================================
-- SOURCE: supabase/migrations/20260902000300_conversation_participant_recursion_fix.sql
-- =============================================================================

-- Robots Helper — Module 2, security fix found by tests/policy/dashboard.test.ts.
-- 03. Break the RLS recursion on conversation_participants.
--
-- THE BUG
--
-- conversation_participants_select_own_conversations (migration 20260902000200) checked
-- membership by querying conversation_participants from inside its own SELECT policy:
--
--   using (exists (select 1 from conversation_participants me where ...))
--
-- This is exactly the trap migration 20260825000200's own header warns about for
-- org_members: a policy on a table that queries that same table recurses through its
-- own RLS. is_org_member() exists specifically so org_members never has to do this.
-- conversation_participants, conversations, and messages all made the same mistake,
-- since conversations_select_participant and messages_select_participant both queried
-- conversation_participants directly too, inheriting the broken self-reference.
--
-- Proven directly: a real participant, signed in with their own token, read zero rows
-- of their own conversation and its messages (tests/policy/dashboard.test.ts, "an actual
-- participant CAN read their own conversation and its messages" — failed before this
-- migration, passes after).
--
-- THE FIX
--
-- The same pattern Module 1 already established: a SECURITY DEFINER helper function
-- that reads conversation_participants as its owner, bypassing RLS rather than
-- re-entering it. All three affected policies are dropped and recreated to call it.

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = auth.uid()
  );
$$;

revoke execute on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated;

drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant
  on public.conversations for select
  to authenticated
  using (public.is_conversation_participant(id));

drop policy if exists conversation_participants_select_own_conversations on public.conversation_participants;
create policy conversation_participants_select_own_conversations
  on public.conversation_participants for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant
  on public.messages for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

comment on function public.is_conversation_participant(uuid) is
  'Whether the caller is a participant in this conversation. SECURITY DEFINER so the '
  'three policies that need it do not re-enter conversation_participants'' own RLS — '
  'the same reason is_org_member() exists for org_members.';


-- =============================================================================
-- SOURCE: supabase/migrations/20260904000100_team_column_permissions.sql
-- =============================================================================

-- Robots Helper — Module 3, Phase 1
-- 11. Column-level permission enforcement on teams.
--
-- THE GAP
--
-- The RLS policy teams_update_with_permission (migration 04) grants UPDATE on the WHOLE
-- ROW if the caller holds EITHER teams.rename OR teams.archive. It does not check which
-- permission is needed for which column. So:
--   * a caller holding only teams.rename can set archived_at — archiving a team they may
--     only rename;
--   * a caller holding only teams.archive can change name — renaming a team they may only
--     archive or restore.
--
-- This is the same mistake migration 09 (enforce_member_column_permissions) fixed on
-- org_members, where any one of members.change_role / suspend / remove unlocked every
-- column. Same shape, same fix.
--
-- THE FIX — additive only, cannot regress anything already tested
--
-- RLS stays as the first, coarse gate: you still need teams.rename OR teams.archive to
-- touch the row at all. This trigger is the second, fine-grained gate: each mutable
-- column requires its own specific permission, checked independently of what unlocked the
-- statement.
--
-- A null actor is server-role tooling (the secret key) — seed scripts and
-- dev_purge_test_data already rely on that trust elsewhere in this schema. Extending it
-- here keeps the trigger from surprising anything that already depends on the service
-- role being trusted. Identity and provenance columns stay frozen for everyone, service
-- role included.

create or replace function public.enforce_team_column_permissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
begin
  -- Identity and provenance are never mutable via UPDATE, for anyone. Moving a team to a
  -- different organization or changing the slug/id that other records point at is not a
  -- permission question — it is corruption. A rename changes the DISPLAY NAME only; the
  -- team keeps its internal id and slug forever (spec §14).
  if new.id <> old.id
     or new.org_id <> old.org_id
     or new.slug <> old.slug
     or new.created_at <> old.created_at then
    raise exception
      'id, org_id, slug and created_at cannot be changed on an existing team. A rename changes the name only.'
      using errcode = '42501';
  end if;

  -- Service-role tooling bypasses the permission checks below (same trust the seed
  -- scripts and the purge helper already have), but not the identity freeze above.
  if v_actor is null then
    return new;
  end if;

  -- name / description are the "rename" column family.
  if (new.name is distinct from old.name or new.description is distinct from old.description)
     and not public.has_permission(old.org_id, 'teams.rename') then
    raise exception 'Renaming a team requires the teams.rename permission.'
      using errcode = '42501';
  end if;

  -- archived_at is the "archive / restore" column family.
  if new.archived_at is distinct from old.archived_at
     and not public.has_permission(old.org_id, 'teams.archive') then
    raise exception 'Archiving or restoring a team requires the teams.archive permission.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_team_column_permissions() from public, anon, authenticated;

drop trigger if exists teams_enforce_column_permissions on public.teams;
create trigger teams_enforce_column_permissions
  before update on public.teams
  for each row
  execute function public.enforce_team_column_permissions();

comment on function public.enforce_team_column_permissions() is
  'Column-level permission enforcement on teams, layered on top of the coarser RLS '
  'policy. Fixes: a caller holding only teams.rename could otherwise set archived_at, and '
  'a caller holding only teams.archive could otherwise change name — the same class of '
  'gap migration 09 fixed on org_members.';
