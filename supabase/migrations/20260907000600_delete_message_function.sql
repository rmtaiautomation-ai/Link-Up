-- Robots Helper — Module 4, second fix found by tests/policy/chat.test.ts.
-- 17. Route message deletion through a function, not a raw UPDATE.
--
-- THE REAL BUG (migration 20260907000500 fixed the wrong layer)
--
-- messages_update_participant's WITH CHECK was never the problem — removing "deleted_at
-- is null" from it changed nothing, because the actual conflict is with the SEPARATE
-- SELECT policy, messages_select_participant:
--
--   using (is_conversation_participant(conversation_id) and deleted_at is null)
--
-- PostgreSQL enforces a table's SELECT policy against the row an UPDATE produces,
-- independently of the UPDATE policy and regardless of whether a client asks for the
-- row back — this was confirmed directly with a raw PostgREST request carrying an
-- explicit "Prefer: return=minimal" header, which still failed identically. This is a
-- real, documented PostgreSQL protection: a table's SELECT policy also gates UPDATE, so
-- a caller cannot casually move a row into a shape that same caller could no longer see.
-- Deleting a message is EXACTLY that transition on purpose — "disappears completely"
-- (spec §21) means becoming invisible under its own SELECT policy, including to its own
-- author — which is precisely the transition this Postgres protection exists to catch.
--
-- THE FIX — the same tool this schema already reaches for whenever RLS's shape doesn't
-- fit an action: a SECURITY DEFINER function. open_direct_conversation() exists because
-- conversations has no INSERT policy at all; transfer_primary_admin() exists because no
-- ordinary UPDATE should be able to move Primary Admin status. delete_message() is the
-- same idea: it runs as the function's owner, which bypasses RLS for its own internal
-- UPDATE (tables are not subject to RLS for their owner unless FORCE ROW LEVEL SECURITY
-- is set, which it is not here), so the SELECT-policy-on-write conflict never arises.
--
-- Nothing about WHO may delete WHAT changes. The coarse "are you even a participant"
-- gate, previously RLS's job, is now an explicit check using the same can_access_message
-- helper every other chat table's policies already use. The fine-grained "your own
-- message, or you hold messages.delete_any" gate is exactly the check
-- enforce_message_column_permissions() already performs — that trigger still fires for
-- this function's internal UPDATE precisely as it does for any other one, because
-- triggers run for every UPDATE regardless of which role or code path issued it.
-- auth.uid() also still resolves to the real caller inside a SECURITY DEFINER function,
-- so deleted_by is still attributed honestly.
--
-- messages_update_participant is UNCHANGED by this migration and still handles editing
-- a message's body — editing never changes deleted_at, so it never hits this conflict.

create or replace function public.delete_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if not public.can_access_message(p_message_id) then
    raise exception 'Message not found.' using errcode = '42501';
  end if;

  -- The permission decision itself — sender, or a messages.delete_any holder — is made
  -- by enforce_message_column_permissions(), which fires on this UPDATE exactly as it
  -- would on any other. This function does not duplicate that logic; it only supplies
  -- the participation gate that RLS would otherwise have provided.
  update public.messages
  set deleted_at = now()
  where id = p_message_id;
end;
$$;

revoke execute on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;

comment on function public.delete_message(uuid) is
  'The sanctioned way to delete a message (spec §21, §22). A raw client UPDATE setting '
  'deleted_at directly will fail: PostgreSQL enforces messages_select_participant''s '
  '"deleted_at is null" against the row an UPDATE produces, so the row-security system '
  'itself blocks moving a message into the exact invisible state a delete requires. '
  'This function runs as its owner, bypassing that check, while '
  'enforce_message_column_permissions() still enforces who may actually do it.';
