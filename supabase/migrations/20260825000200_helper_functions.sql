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
