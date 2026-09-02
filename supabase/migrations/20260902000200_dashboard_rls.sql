-- Robots Helper — Module 2, Phase 1
-- 02. Row Level Security and grants for the Dashboard tables.
--
-- Same two rules as Module 1's migration 04:
--   * RLS is enabled on every table without exception.
--   * No writes: every insert/update/delete privilege is revoked from application
--     roles. Nothing in Module 2 has a write path, so nothing should have the
--     privilege to attempt one — belt and braces alongside the absent policies.

alter table public.meetings                 enable row level security;
alter table public.meeting_participants     enable row level security;
alter table public.client_bookings          enable row level security;
alter table public.conversations            enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                 enable row level security;
alter table public.client_follow_ups        enable row level security;
alter table public.notifications            enable row level security;

-- ---------------------------------------------------------------------------
-- meetings / meeting_participants
-- ---------------------------------------------------------------------------
-- Readable by any active member of the organization (so a team-wide meetings list
-- is possible later); the Dashboard's own "Upcoming Meetings" query additionally
-- filters to the caller's own participation in application code, per spec §19.

create policy meetings_select_same_org
  on public.meetings for select
  to authenticated
  using (public.is_org_member(org_id));

create policy meeting_participants_select_same_org
  on public.meeting_participants for select
  to authenticated
  using (
    exists (
      select 1 from public.meetings m
      where m.id = meeting_id and public.is_org_member(m.org_id)
    )
  );

-- ---------------------------------------------------------------------------
-- client_bookings
-- ---------------------------------------------------------------------------

create policy client_bookings_select_same_org
  on public.client_bookings for select
  to authenticated
  using (public.is_org_member(org_id));

-- ---------------------------------------------------------------------------
-- conversations / conversation_participants / messages
-- ---------------------------------------------------------------------------
-- A conversation and its messages are readable only by someone who is actually a
-- participant — org membership alone is not enough. This is stricter than the
-- other Dashboard tables on purpose: a chat preview is not org-wide the way a
-- meeting list is.

create policy conversations_select_participant
  on public.conversations for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = id and cp.user_id = auth.uid()
    )
  );

create policy conversation_participants_select_own_conversations
  on public.conversation_participants for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants me
      where me.conversation_id = conversation_id and me.user_id = auth.uid()
    )
  );

create policy messages_select_participant
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id and cp.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- client_follow_ups
-- ---------------------------------------------------------------------------

create policy client_follow_ups_select_same_org
  on public.client_follow_ups for select
  to authenticated
  using (public.is_org_member(org_id));

-- ---------------------------------------------------------------------------
-- notifications — personal, not just org-scoped
-- ---------------------------------------------------------------------------
-- The strictest policy in this file: a notification is readable only by the user
-- it belongs to. This is the row the cross-user isolation test in
-- tests/policy targets directly.

create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id));

-- ---------------------------------------------------------------------------
-- Privileges — read-only, no exceptions
-- ---------------------------------------------------------------------------

revoke insert, update, delete on
  public.meetings,
  public.meeting_participants,
  public.client_bookings,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.client_follow_ups,
  public.notifications
from anon, authenticated;

-- Nothing anonymous reaches Dashboard data. Sign-in is handled entirely by
-- Supabase Auth, same as every other business table.
revoke all on
  public.meetings,
  public.meeting_participants,
  public.client_bookings,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.client_follow_ups,
  public.notifications
from anon;

-- presence_for() is SECURITY DEFINER and answers only about a shared-org colleague
-- or the caller themself (enforced inside the function) — safe for any signed-in
-- user, and must never be reachable by anon.
revoke execute on function public.presence_for(uuid) from public;
grant execute on function public.presence_for(uuid) to authenticated;
