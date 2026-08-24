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
