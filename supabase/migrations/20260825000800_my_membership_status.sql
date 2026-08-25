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
