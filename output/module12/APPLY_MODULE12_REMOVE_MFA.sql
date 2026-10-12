-- Apply ONLY this forward correction to the existing project; do not rerun the full schema.
-- Source: supabase/migrations/20261012000400_module12_remove_mfa.sql
begin;

-- Horace's revised requirement: approved-member sign-in without platform MFA.
-- Forward migration after Module 12. RLS, role checks, and meeting fixes stay enabled.
-- No users, MFA factors, enrollment timestamps, or business records are rewritten.

-- Remove only Module 12's named MFA policies, including tables added since rollout.
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
    where schemaname = 'public'
      and (policyname = 'module12_mfa_required'
        or (tablename in ('org_members', 'profiles') and policyname in (
          'module12_mfa_select', 'module12_mfa_insert', 'module12_mfa_update', 'module12_mfa_delete'))
        or (tablename = 'org_members' and policyname = 'org_members_mfa_setup_own'))
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end;
$$;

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

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select
    exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id = auth.uid()
    )
    or exists (
      select 1
      from public.conversations c
      join public.team_members tm on tm.team_id = c.team_id
      where c.id = p_conversation_id
        and c.kind = 'team'
        and tm.user_id = auth.uid()
        and tm.removed_at is null
        and public.is_org_member(c.org_id)
    );
$$;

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

-- The retired enrollment API and helper have no remaining app callers.
-- No CASCADE: an unexpected catalog dependency aborts rather than removing other rules.
drop function if exists public.mark_mfa_enrolled();
drop function if exists public.session_mfa_satisfied();

delete from public.member_permissions where permission_key = 'security.mfa_required';
delete from public.role_permissions where permission_key = 'security.mfa_required';
delete from public.permissions where key = 'security.mfa_required';

commit;
