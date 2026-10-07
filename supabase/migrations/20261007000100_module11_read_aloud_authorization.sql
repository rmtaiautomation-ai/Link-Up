-- Robots Helper - Module 11 correction
-- Keep one database-backed Primary Admin and make Read Aloud authorization explicit:
--   * Primary Admin: automatic access, independent of member permission overrides.
--   * Administrator: access only with accessibility.read_aloud.
--   * Every other role: denied, even if an invalid/stale grant row exists.

create or replace function public.read_aloud_message(p_message_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_conv       uuid;
  v_org        uuid;
  v_body       text;
  v_kind       public.message_kind;
  v_transcript text;
  v_role       public.org_role;
begin
  select m.conversation_id, m.body, m.kind, c.org_id
    into v_conv, v_body, v_kind, v_org
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.id = p_message_id
    and m.deleted_at is null;

  -- Check participation before authorization so probing ids reveals nothing.
  if v_conv is null or not public.is_conversation_participant(v_conv) then
    raise exception 'Message not found.' using errcode = '42501';
  end if;

  v_role := public.current_org_role(v_org);

  if v_role = 'primary_admin' then
    null; -- Role-owned access: no member-level permission row can remove it.
  elsif v_role = 'administrator'
    and public.has_permission(v_org, 'accessibility.read_aloud') then
    null;
  else
    raise exception 'Read Aloud is not available for your account.' using errcode = '42501';
  end if;

  if v_kind = 'voice' then
    select vm.transcript into v_transcript
    from public.voice_messages vm
    where vm.message_id = p_message_id;
    return coalesce(v_transcript, '');
  end if;

  return v_body;
end;
$$;

revoke execute on function public.read_aloud_message(uuid) from public, anon;
grant execute on function public.read_aloud_message(uuid) to authenticated;

comment on function public.read_aloud_message(uuid) is
  'Returns speakable message text to a participant when the caller is the Primary Admin '
  'or an Administrator explicitly granted accessibility.read_aloud. Other roles are denied.';
