-- Run this small follow-up after APPLY_MODULE12_FIXES.sql has committed.
-- Do NOT rerun the original Module 9 / Module 12 bundle on the existing project.
-- Fixes authorized meeting creation with a returned ID; preserves MFA/org isolation.
-- Then rerun tests/policy/module12-database.test.ts and the full regression suite.
begin;

drop policy if exists meetings_select_same_org on public.meetings;
create policy meetings_select_same_org on public.meetings for select to authenticated
using (
  public.is_org_member(org_id)
  and (host_id = auth.uid() or public.can_access_meeting(id))
);

commit;
