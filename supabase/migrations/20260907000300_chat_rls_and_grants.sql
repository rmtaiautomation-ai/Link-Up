-- Robots Helper — Module 4, Phase 1
-- 14. Chat row level security, grants and write policies.
--
-- A DELIBERATE CHANGE TO A MODULE 2 GUARANTEE — READ THIS BEFORE ASSUMING A REGRESSION
--
-- Module 2 revoked insert, update and delete on conversations, conversation_participants
-- and messages, and proved in tests/policy/dashboard.test.ts that NO write path existed.
-- That was correct then: Module 2 shipped a read-only chat preview and had no business
-- letting anything write.
--
-- Module 4 is the chat module, so writes must become possible. The Module 2 assertion is
-- therefore updated rather than deleted, and it becomes a stronger claim:
--
--   before — "nobody can write to these tables at all"
--   after  — "writes are possible only for a participant, only as themselves, and only
--             to the columns their permissions allow"
--
-- What does NOT change:
--   * DELETE stays revoked everywhere. Rule 4 is untouched — deleting a message and
--     removing a reaction are both timestamps.
--   * conversations and conversation_participants keep INSERT and UPDATE revoked. Every
--     conversation is created by open_direct_conversation() or team_conversation_id(),
--     and last_message_at is maintained by a trigger, so there is one attackable surface
--     instead of three.

-- ---------------------------------------------------------------------------
-- messages — read, send, edit, soft delete
-- ---------------------------------------------------------------------------

-- Spec §21: a deleted message disappears completely. Filtering it here rather than in
-- the query means it is gone for everyone, including its own author, and gone from a
-- raw API call too — not merely hidden by the interface.
drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant
  on public.messages for select
  to authenticated
  using (
    public.is_conversation_participant(conversation_id)
    and deleted_at is null
  );

-- You may only post into a conversation you belong to, and only as yourself. sender_id
-- is checked against auth.uid() here so a forged sender is rejected by the database.
drop policy if exists messages_insert_participant on public.messages;
create policy messages_insert_participant
  on public.messages for insert
  to authenticated
  with check (
    public.is_conversation_participant(conversation_id)
    and sender_id = auth.uid()
  );

-- The coarse gate: a participant may update a live message in their conversation. WHICH
-- columns, and whose message, is decided by enforce_message_column_permissions() — the
-- same two-layer arrangement used for org_members and teams.
drop policy if exists messages_update_participant on public.messages;
create policy messages_update_participant
  on public.messages for update
  to authenticated
  using (
    public.is_conversation_participant(conversation_id)
    and deleted_at is null
  )
  with check (
    public.is_conversation_participant(conversation_id)
  );

grant insert, update on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- message_reactions — spec §13
-- ---------------------------------------------------------------------------

alter table public.message_reactions enable row level security;

drop policy if exists message_reactions_select_participant on public.message_reactions;
create policy message_reactions_select_participant
  on public.message_reactions for select
  to authenticated
  using (public.can_access_message(message_id));

drop policy if exists message_reactions_insert_own on public.message_reactions;
create policy message_reactions_insert_own
  on public.message_reactions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.can_access_message(message_id)
  );

-- Toggling a reaction off sets removed_at; toggling it back on clears it. Either way it
-- is your own row, on a message you can still see.
drop policy if exists message_reactions_update_own on public.message_reactions;
create policy message_reactions_update_own
  on public.message_reactions for update
  to authenticated
  using (
    user_id = auth.uid()
    and public.can_access_message(message_id)
  )
  with check (user_id = auth.uid());

grant select, insert, update on public.message_reactions to authenticated;

-- ---------------------------------------------------------------------------
-- message_attachments — spec §11
-- ---------------------------------------------------------------------------

alter table public.message_attachments enable row level security;

drop policy if exists message_attachments_select_participant on public.message_attachments;
create policy message_attachments_select_participant
  on public.message_attachments for select
  to authenticated
  using (public.can_access_message(message_id));

-- You attach files to your own message only.
drop policy if exists message_attachments_insert_own_message on public.message_attachments;
create policy message_attachments_insert_own_message
  on public.message_attachments for insert
  to authenticated
  with check (public.is_message_sender(message_id));

grant select, insert on public.message_attachments to authenticated;

-- ---------------------------------------------------------------------------
-- voice_messages — spec §17, §18, §19
-- ---------------------------------------------------------------------------

alter table public.voice_messages enable row level security;

drop policy if exists voice_messages_select_participant on public.voice_messages;
create policy voice_messages_select_participant
  on public.voice_messages for select
  to authenticated
  using (public.can_access_message(message_id));

drop policy if exists voice_messages_insert_own_message on public.voice_messages;
create policy voice_messages_insert_own_message
  on public.voice_messages for insert
  to authenticated
  with check (public.is_message_sender(message_id));

-- The transcript lands after the recording is sent (browser recognition finishes
-- asynchronously), so the sender needs to be able to fill it in afterwards.
drop policy if exists voice_messages_update_own_message on public.voice_messages;
create policy voice_messages_update_own_message
  on public.voice_messages for update
  to authenticated
  using (public.is_message_sender(message_id))
  with check (public.is_message_sender(message_id));

grant select, insert, update on public.voice_messages to authenticated;

-- ---------------------------------------------------------------------------
-- message_deliveries — spec §23
-- ---------------------------------------------------------------------------

alter table public.message_deliveries enable row level security;

-- Participants can read delivery rows, which is how a sender's message shows Delivered.
-- Note what this does NOT expose: there is no opened_at, no read_at, and nothing here
-- says anyone looked at the message (spec §23).
drop policy if exists message_deliveries_select_participant on public.message_deliveries;
create policy message_deliveries_select_participant
  on public.message_deliveries for select
  to authenticated
  using (public.can_access_message(message_id));

-- You may only record your own device receiving a message.
drop policy if exists message_deliveries_insert_own on public.message_deliveries;
create policy message_deliveries_insert_own
  on public.message_deliveries for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.can_access_message(message_id)
  );

grant select, insert on public.message_deliveries to authenticated;

-- ---------------------------------------------------------------------------
-- Nothing anonymous, and nothing deletable
-- ---------------------------------------------------------------------------

revoke all on
  public.message_reactions,
  public.message_attachments,
  public.voice_messages,
  public.message_deliveries
from anon;

-- Rule 4, restated for the four new tables. Revoking the privilege means a DELETE fails
-- even if a future policy were written by mistake.
revoke delete on
  public.messages,
  public.message_reactions,
  public.message_attachments,
  public.voice_messages,
  public.message_deliveries
from anon, authenticated;

-- conversations and conversation_participants are deliberately NOT granted anything new.
-- Creation goes through open_direct_conversation() / team_conversation_id(); ordering is
-- maintained by the messages_touch_conversation trigger.
