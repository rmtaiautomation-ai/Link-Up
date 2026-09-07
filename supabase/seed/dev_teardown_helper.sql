-- Robots Helper — DEV FIXTURE ONLY. Never run this against production.
--
-- WHY THIS IS NEEDED
--
-- The Phase 3 tests create throwaway organizations, each with a Primary Admin. Tearing
-- them down is blocked by the protection trigger, which refuses to delete a Primary
-- Admin row no matter who asks — including the service-role key. That refusal is the
-- feature working correctly, so the fix is not to weaken the trigger but to give the
-- test harness the same sanctioned break-glass path transfer_primary_admin() uses.
--
-- WHY IT IS SAFE
--
--   * It can only ever touch organizations whose slug starts with 'rh-test-', and users
--     whose email matches 'rh-test-%@example.com'. It is incapable of deleting the real
--     Robots Helper organization or a real person, whatever it is passed — it takes no
--     arguments at all.
--   * EXECUTE is granted to service_role only. anon and authenticated cannot reach it,
--     so it adds no surface to the application.
--   * The break-glass GUC is set with SET LOCAL, so it expires with the transaction.

create or replace function public.dev_purge_test_data()
returns table (orgs_removed int, users_removed int)
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_org_ids uuid[];
  v_orgs    int := 0;
  v_users   int := 0;
begin
  select coalesce(array_agg(id), '{}')
  into v_org_ids
  from public.organizations
  where slug like 'rh-test-%';

  -- Lift the Primary Admin guard for this transaction only.
  perform set_config('rh.allow_primary_admin_change', 'on', true);

  delete from public.audit_log where org_id = any(v_org_ids);

  delete from public.member_permissions
  where org_member_id in (select id from public.org_members where org_id = any(v_org_ids));

  -- Conversations go BEFORE teams: Module 4 gave a team conversation a team_id foreign
  -- key, so deleting a test team while its conversation still exists is a constraint
  -- violation that would break teardown for the whole suite. Child rows first as always;
  -- reactions, attachments, voice rows and delivery receipts all cascade from messages.
  delete from public.messages
  where conversation_id in (select id from public.conversations where org_id = any(v_org_ids));
  delete from public.conversation_participants
  where conversation_id in (select id from public.conversations where org_id = any(v_org_ids));
  delete from public.conversations where org_id = any(v_org_ids);

  delete from public.team_members
  where team_id in (select id from public.teams where org_id = any(v_org_ids));

  delete from public.teams where org_id = any(v_org_ids);

  delete from public.meeting_participants
  where meeting_id in (select id from public.meetings where org_id = any(v_org_ids));
  delete from public.meetings where org_id = any(v_org_ids);

  delete from public.client_bookings where org_id = any(v_org_ids);
  delete from public.client_follow_ups where org_id = any(v_org_ids);
  delete from public.notifications where org_id = any(v_org_ids);

  delete from public.org_members where org_id = any(v_org_ids);

  delete from public.organizations where id = any(v_org_ids);
  get diagnostics v_orgs = row_count;

  -- Profiles cascade from auth.users.
  delete from auth.users where email like 'rh-test-%@example.com';
  get diagnostics v_users = row_count;

  perform set_config('rh.allow_primary_admin_change', 'off', true);

  return query select v_orgs, v_users;
end;
$$;

revoke execute on function public.dev_purge_test_data() from public, anon, authenticated;
grant execute on function public.dev_purge_test_data() to service_role;

comment on function public.dev_purge_test_data() is
  'DEV ONLY. Removes Phase 3 test fixtures (rh-test-* orgs and rh-test-*@example.com '
  'users). Cannot touch real data: the slug and email patterns are hard-coded. Drop this '
  'function before any production use.';

-- Clean up whatever the last test run left behind.
select * from public.dev_purge_test_data();

-- To remove this helper entirely before production:
--   drop function if exists public.dev_purge_test_data();
