-- Restore MFA only together with the previous application version.
-- Existing MFA factors/timestamps were retained by the removal migration.
begin;

-- Module 12 database MFA: UI redirects alone do not protect direct REST/RPC requests.
-- https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins
-- Apply after the Module 12 security migration. No account records are rewritten.

create or replace function public.session_mfa_satisfied()
returns boolean language sql stable security definer set search_path = public, pg_catalog
as $$
  select coalesce((auth.jwt()->>'aal') = 'aal2', false) or (
    not exists (
      select 1 from public.org_members m where m.user_id = auth.uid()
        and m.status = 'active' and m.removed_at is null
        and m.role in ('primary_admin', 'administrator')
    ) and not exists (
      select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
    )
  );
$$;
revoke all on function public.session_mfa_satisfied() from public, anon;
grant execute on function public.session_mfa_satisfied() to authenticated;

-- Existing permissive policies remain in place; this extra condition cannot grant access.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('org_members', 'profiles')
  loop
    execute format('drop policy if exists module12_mfa_required on public.%I', r.relname);
    execute format('create policy module12_mfa_required on public.%I as restrictive for all to authenticated using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()))', r.relname);
  end loop;
end;
$$;

-- Allow only the caller's own active membership/profile metadata for the enrollment gate.
drop policy if exists org_members_mfa_setup_own on public.org_members;
create policy org_members_mfa_setup_own on public.org_members for select to authenticated
using (user_id = auth.uid() and status = 'active' and removed_at is null);
drop policy if exists module12_mfa_select on public.org_members;
create policy module12_mfa_select on public.org_members as restrictive for select to authenticated
using (user_id = auth.uid() or (select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_insert on public.org_members;
create policy module12_mfa_insert on public.org_members as restrictive for insert to authenticated
with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_update on public.org_members;
create policy module12_mfa_update on public.org_members as restrictive for update to authenticated
using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_delete on public.org_members;
create policy module12_mfa_delete on public.org_members as restrictive for delete to authenticated
using ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_select on public.profiles;
create policy module12_mfa_select on public.profiles as restrictive for select to authenticated
using (id = auth.uid() or (select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_insert on public.profiles;
create policy module12_mfa_insert on public.profiles as restrictive for insert to authenticated
with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_update on public.profiles;
create policy module12_mfa_update on public.profiles as restrictive for update to authenticated
using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()));

create or replace function public.mark_mfa_enrolled()
returns void language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verify a second factor first.' using errcode = '42501';
  end if;
  update public.org_members set mfa_enrolled_at = now()
  where user_id = auth.uid() and status = 'active' and removed_at is null and mfa_enrolled_at is null;
end;
$$;
revoke all on function public.mark_mfa_enrolled() from public, anon;
grant execute on function public.mark_mfa_enrolled() to authenticated;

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
      and public.session_mfa_satisfied()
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
      and public.session_mfa_satisfied()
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
      and public.session_mfa_satisfied()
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
      and public.session_mfa_satisfied()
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
      and public.session_mfa_satisfied()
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
  select public.session_mfa_satisfied() and (exists (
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
    ));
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
  if not public.session_mfa_satisfied() then
    raise exception 'Complete MFA before transferring Primary Admin.' using errcode = '42501';
  end if;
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


insert into public.permissions (key, description, hidden)
values ('security.mfa_required', 'This role is required to enrol in two-factor authentication', false)
on conflict (key) do update set description = excluded.description, hidden = excluded.hidden;
insert into public.role_permissions (role, permission_key)
values ('administrator', 'security.mfa_required') on conflict do nothing;
commit;
