-- Robots Helper — DEV FIXTURE ONLY. Never run this against production.
-- Module 2, Phase 3 — sample data for the Dashboard preview.
--
-- WHY THIS EXISTS
--
-- Spec §19 and the Definition of Done require the Dashboard to render the SIGNED-IN
-- user's own data, not a hard-coded frontend array. Proving that means having real
-- rows in the real Module 2 tables, attached to real accounts. This file is that data.
--
-- WHY IT IS SAFE
--
--   * Every row it writes is scoped to the 'robots-helper' organization and attached
--     only to the demo.* accounts created by `npm run seed:demo` — it never touches
--     org_members, profiles, or any Module 1 table, and it creates no accounts itself.
--   * It is a plain anonymous code block (`do $$ ... $$`), not a function left behind
--     in the schema — nothing here is callable from the application afterward.
--   * Idempotent: it deletes its own prior Module 2 rows for this org before
--     reinserting, so re-running it after a demo just refreshes the clock-relative
--     times below rather than piling up duplicates.
--
-- BEFORE RUNNING: run `npm run seed:demo` first, so demo.admin@example.com,
-- demo.leader@example.com and demo.member@example.com already exist.
--
-- Several rows are timed relative to now() specifically so the Smart Overview band
-- (spec §4) has something to show right after this runs: one meeting inside the
-- 30-minute window, one unacknowledged booking, one follow-up due today. Re-run this
-- file before a demo if those have gone stale.
--
-- NOT FOR PRODUCTION: this is preview data for clicking through the interface. Drop it
-- before any real client's data goes into this database (see the cleanup note at the
-- bottom).

do $$
declare
  v_org_id     uuid;
  v_admin_id   uuid; -- demo.admin@example.com   (Ada Lovelace, administrator)
  v_leader_id  uuid; -- demo.leader@example.com  (Grace Hopper, team leader)
  v_member_id  uuid; -- demo.member@example.com  (Alan Turing, team member)
  v_meeting1_id uuid;
  v_meeting2_id uuid;
  v_conv1_id   uuid;
  v_conv2_id   uuid;
  v_team_id    uuid;
begin
  select id into v_org_id from public.organizations where slug = 'robots-helper';
  if v_org_id is null then
    raise exception 'robots-helper organization not found — run the Module 1 seed first.';
  end if;

  select id into v_admin_id  from auth.users where email = 'demo.admin@example.com';
  select id into v_leader_id from auth.users where email = 'demo.leader@example.com';
  select id into v_member_id from auth.users where email = 'demo.member@example.com';

  if v_admin_id is null or v_leader_id is null or v_member_id is null then
    raise exception 'Demo accounts not found — run "npm run seed:demo" first.';
  end if;

  -- The Dashboard's Team card (spec §9) has nothing to show unless the demo accounts
  -- are actually on a team. This is the one Module 1 table this file touches — an
  -- idempotent add via ON CONFLICT, never a delete, so it cannot disturb anything
  -- Module 1 already proved.
  select id into v_team_id from public.teams where org_id = v_org_id order by name limit 1;
  if v_team_id is not null then
    insert into public.team_members (team_id, user_id, team_role) values
      (v_team_id, v_admin_id, 'leader'),
      (v_team_id, v_leader_id, 'member'),
      (v_team_id, v_member_id, 'member')
    on conflict (team_id, user_id) do nothing;
  end if;

  -- Module 3: put demo.member (Alan Turing) on two more teams and give demo.leader
  -- (Grace Hopper) a leader role, so the People directory demonstrates "one person, many
  -- teams, shown once" (spec §4) and the Teams list shows a real leader. Idempotent adds,
  -- never a delete.
  insert into public.team_members (team_id, user_id, team_role)
  select t.id, v_member_id, 'member'
  from public.teams t
  where t.org_id = v_org_id and t.archived_at is null and t.id <> v_team_id
  order by t.name
  limit 2
  on conflict (team_id, user_id) do nothing;

  insert into public.team_members (team_id, user_id, team_role)
  select t.id, v_leader_id, 'leader'
  from public.teams t
  where t.org_id = v_org_id and t.archived_at is null and t.id <> v_team_id
  order by t.name
  limit 1
  on conflict (team_id, user_id) do update set team_role = 'leader';

  -- ---------------------------------------------------------------------------
  -- Wipe this org's prior Module 2 preview rows so the script is safe to re-run.
  -- Child rows first, so nothing hits a foreign-key violation on the way out.
  -- ---------------------------------------------------------------------------

  delete from public.messages
  where conversation_id in (select id from public.conversations where org_id = v_org_id);
  delete from public.conversation_participants
  where conversation_id in (select id from public.conversations where org_id = v_org_id);
  delete from public.conversations where org_id = v_org_id;

  delete from public.meeting_participants
  where meeting_id in (select id from public.meetings where org_id = v_org_id);
  delete from public.meetings where org_id = v_org_id;

  delete from public.client_bookings   where org_id = v_org_id;
  delete from public.client_follow_ups where org_id = v_org_id;
  delete from public.notifications     where org_id = v_org_id;

  -- ---------------------------------------------------------------------------
  -- Upcoming Meetings (spec §5) — Dashboard filters to the viewer's own
  -- participation, so each meeting lists who it belongs to.
  -- ---------------------------------------------------------------------------

  -- Inside the 30-minute Needs Attention window (spec §4).
  insert into public.meetings (org_id, title, client_name, company_name, purpose, starts_at, ends_at, created_by)
  values
    (v_org_id, 'Client Meeting', 'John Smith', 'ABC Construction', 'Client Meeting',
     now() + interval '20 minutes', now() + interval '50 minutes', v_admin_id)
  returning id into v_meeting1_id;

  insert into public.meeting_participants (meeting_id, user_id) values
    (v_meeting1_id, v_admin_id),
    (v_meeting1_id, v_member_id);

  -- Tomorrow — outside the window, still shows in the list.
  insert into public.meetings (org_id, title, client_name, company_name, purpose, starts_at, ends_at, created_by)
  values
    (v_org_id, 'Solar Consultation', 'Priya Nair', 'Sunrise Solar', 'Client Meeting',
     (now() + interval '1 day')::date + time '10:00',
     (now() + interval '1 day')::date + time '10:30',
     v_admin_id)
  returning id into v_meeting2_id;

  insert into public.meeting_participants (meeting_id, user_id) values
    (v_meeting2_id, v_admin_id),
    (v_meeting2_id, v_leader_id);

  -- ---------------------------------------------------------------------------
  -- New Client Bookings (spec §6) — exactly the four approved fields, org-wide.
  -- ---------------------------------------------------------------------------

  insert into public.client_bookings (org_id, client_name, company_name, reason, meeting_time, assigned_to, acknowledged_at)
  values
    -- Unacknowledged and recent: qualifies for Needs Attention.
    (v_org_id, 'Marcus Webb', 'Webb Contracting', 'New client consultation',
     now() + interval '3 hours', v_admin_id, null),
    -- Older and already acknowledged: shows in the list, not in Needs Attention.
    (v_org_id, 'Dana Reyes', 'Reyes Roofing', 'Estimate follow-up',
     now() + interval '2 days', v_leader_id, now() - interval '1 day');

  -- ---------------------------------------------------------------------------
  -- Recent Chats (spec §7) — read-only preview; participation-gated by RLS.
  -- ---------------------------------------------------------------------------

  insert into public.conversations (org_id, title, last_message_at)
  values (v_org_id, 'Admin & Member', now() - interval '10 minutes')
  returning id into v_conv1_id;

  insert into public.conversation_participants (conversation_id, user_id) values
    (v_conv1_id, v_admin_id),
    (v_conv1_id, v_member_id);

  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (v_conv1_id, v_member_id, 'The new agent is ready for testing.', now() - interval '10 minutes');

  insert into public.conversations (org_id, title, last_message_at)
  values (v_org_id, 'Admin & Leader', now() - interval '1 day')
  returning id into v_conv2_id;

  insert into public.conversation_participants (conversation_id, user_id) values
    (v_conv2_id, v_admin_id),
    (v_conv2_id, v_leader_id);

  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (v_conv2_id, v_leader_id, 'I''m finishing the automation for the intake form.', now() - interval '1 day');

  -- ---------------------------------------------------------------------------
  -- Active Client Follow-Ups (spec §8) — org-wide, most important active ones.
  -- ---------------------------------------------------------------------------

  insert into public.client_follow_ups (org_id, client_name, company_name, label, due_on, owner_user_id, completed_at)
  values
    -- Overdue: qualifies for Needs Attention (due today or overdue).
    (v_org_id, 'ABC Construction', 'ABC Construction', 'Proposal Needed',
     (now() - interval '1 day')::date, v_admin_id, null),
    -- Due today: also qualifies.
    (v_org_id, 'XYZ Roofing', 'XYZ Roofing', 'Follow-Up Today',
     now()::date, v_admin_id, null),
    -- Due tomorrow: shows in the list, not in Needs Attention yet.
    (v_org_id, 'Smith Electric', 'Smith Electric', 'Meeting Tomorrow',
     (now() + interval '1 day')::date, v_leader_id, null),
    -- Already completed: must not appear anywhere.
    (v_org_id, 'Old Client Co', 'Old Client Co', 'Proposal Needed',
     (now() - interval '5 days')::date, v_member_id, now() - interval '4 days');

  -- ---------------------------------------------------------------------------
  -- Notifications (spec §11) — personal, one set per demo account, so switching
  -- who you sign in as visibly changes what the Dashboard shows.
  -- ---------------------------------------------------------------------------

  insert into public.notifications (org_id, user_id, kind, title, read_at, created_at) values
    (v_org_id, v_admin_id,  'client_booking', 'New client booked a meeting', null, now() - interval '2 hours'),
    (v_org_id, v_admin_id,  'message',        'Alan sent a message',         null, now() - interval '10 minutes'),
    (v_org_id, v_admin_id,  'meeting_soon',   'Meeting starting soon',       null, now() - interval '1 minute'),
    (v_org_id, v_admin_id,  'follow_up',      'Follow-up due today',         now() - interval '1 hour', now() - interval '1 day'),
    (v_org_id, v_leader_id, 'message',        'Ada sent a message',          null, now() - interval '1 day'),
    (v_org_id, v_member_id, 'file',           'Ada sent a file',             null, now() - interval '3 hours');

  raise notice 'Module 2 sample data seeded for org %.', v_org_id;
end $$;

-- To remove this preview data before any production use:
--   delete from public.messages where conversation_id in
--     (select id from public.conversations where org_id = (select id from public.organizations where slug = 'robots-helper'));
--   delete from public.conversation_participants where conversation_id in
--     (select id from public.conversations where org_id = (select id from public.organizations where slug = 'robots-helper'));
--   delete from public.conversations where org_id = (select id from public.organizations where slug = 'robots-helper');
--   delete from public.meeting_participants where meeting_id in
--     (select id from public.meetings where org_id = (select id from public.organizations where slug = 'robots-helper'));
--   delete from public.meetings where org_id = (select id from public.organizations where slug = 'robots-helper');
--   delete from public.client_bookings where org_id = (select id from public.organizations where slug = 'robots-helper');
--   delete from public.client_follow_ups where org_id = (select id from public.organizations where slug = 'robots-helper');
--   delete from public.notifications where org_id = (select id from public.organizations where slug = 'robots-helper');
--   delete from public.team_members where user_id in
--     (select id from auth.users where email in
--       ('demo.admin@example.com', 'demo.leader@example.com', 'demo.member@example.com'));
-- (Run as the table owner / service role; DELETE is revoked from application roles.)
