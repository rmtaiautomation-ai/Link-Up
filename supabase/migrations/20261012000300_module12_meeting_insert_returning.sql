-- Module 12 follow-up: preserve authorized INSERT ... RETURNING for meeting hosts.
-- A STABLE lookup of the meetings table cannot see the new row in the same
-- command's snapshot. Check host ownership directly on the row under review.
-- https://www.postgresql.org/docs/current/spi-visibility.html
-- No business records, privileges, or MFA rules are rewritten.

drop policy if exists meetings_select_same_org on public.meetings;
create policy meetings_select_same_org on public.meetings for select to authenticated
using (
  public.is_org_member(org_id)
  and (host_id = auth.uid() or public.can_access_meeting(id))
);
