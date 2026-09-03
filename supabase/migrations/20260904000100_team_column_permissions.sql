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
