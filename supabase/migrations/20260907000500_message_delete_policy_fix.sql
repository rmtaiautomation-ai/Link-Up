-- Robots Helper — Module 4, security fix found by tests/policy/chat.test.ts.
-- 16. Fix a self-defeating UPDATE policy on messages.
--
-- THE BUG
--
-- messages_update_participant (migration 20260907000300) put "deleted_at is null" in
-- its USING clause, alongside the participant check:
--
--   using (is_conversation_participant(conversation_id) and deleted_at is null)
--
-- The intent was "you can only update a message that isn't already deleted." But
-- PostgreSQL re-validates a permissive UPDATE policy's USING expression against the
-- resulting row, not only the row as it stood before the update, whenever a value the
-- USING clause depends on changes as part of that same update. Setting deleted_at to a
-- real timestamp makes "deleted_at is null" false on the row produced by the update —
-- so the very act of deleting a message caused it to fail its own permission check.
-- Editing a message's body was unaffected, because body plays no part in that clause.
--
-- Proven directly: the message author's own token, deleting their own message,
-- received "new row violates row-level security policy for table messages" — not the
-- trigger's own clear error, PostgreSQL's generic one. tests/policy/chat.test.ts's
-- three positive delete tests (author, Primary Admin, a granted messages.delete_any
-- holder) all failed with exactly this shape before this migration.
--
-- THE FIX — the same two-layer split already used everywhere else in this schema
--
-- RLS's job is the coarse question: are you a participant? "Is this message already
-- gone" belongs to enforce_message_column_permissions() (migration 20260907000200),
-- which already asks exactly that — old.deleted_at is not null — for both the body-edit
-- and the delete branch, and raises its own clear 42501 message when it is. Removing
-- the redundant, self-defeating clause from RLS costs nothing: the trigger's guard was
-- already doing this job correctly and is untouched by this migration.

drop policy if exists messages_update_participant on public.messages;
create policy messages_update_participant
  on public.messages for update
  to authenticated
  using (public.is_conversation_participant(conversation_id))
  with check (public.is_conversation_participant(conversation_id));

comment on policy messages_update_participant on public.messages is
  'Coarse gate: any participant may attempt to update a live message in their '
  'conversation. Column-level "who may touch what, and not an already-deleted row" is '
  'enforced by enforce_message_column_permissions() — not repeated here, because '
  'repeating deleted_at is null here previously made the delete action fail against '
  'its own permission check.';
