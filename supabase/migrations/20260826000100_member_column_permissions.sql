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
