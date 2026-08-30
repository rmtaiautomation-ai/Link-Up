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
