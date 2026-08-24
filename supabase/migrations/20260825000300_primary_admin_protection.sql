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
