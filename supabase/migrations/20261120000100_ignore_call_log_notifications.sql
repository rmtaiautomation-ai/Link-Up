-- Skip notification triggers for call_log system messages.
-- Dedicated call notifications (like missed_call) handle call alerts directly.
create or replace function public.on_message_created_notify()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_org_id       uuid;
  v_conv_kind    public.conversation_kind;
  v_team_id      uuid;
  v_sender_name  text;
  v_team_name    text;
  v_title        text;
  v_body         text;
  v_kind         public.notification_kind;
  r              record;
begin
  -- Deleted messages do not generate notifications
  if NEW.deleted_at is not null then
    return NEW;
  end if;

  -- System call logs do not generate chat message notifications
  if NEW.kind = 'call_log' or NEW.body like '{"event":%' then
    return NEW;
  end if;

  -- Fetch conversation metadata
  select org_id, kind, team_id
  into v_org_id, v_conv_kind, v_team_id
  from public.conversations
  where id = NEW.conversation_id;

  if not found then
    return NEW;
  end if;

  -- Fetch sender name
  select coalesce(nullif(btrim(full_name), ''), 'Team member')
  into v_sender_name
  from public.profiles
  where id = NEW.sender_id;

  if v_conv_kind = 'team' then
    v_kind := 'team_message';
    select name into v_team_name from public.teams where id = v_team_id;
    v_title := v_sender_name || ' in ' || coalesce(v_team_name, 'team');
  else
    v_kind := 'message';
    v_title := v_sender_name;
  end if;

  -- Format preview body
  if NEW.kind = 'voice' then
    v_body := 'Sent a voice message';
  elsif length(btrim(NEW.body)) > 120 then
    v_body := substring(btrim(NEW.body) from 1 for 117) || '...';
  else
    v_body := btrim(NEW.body);
  end if;

  -- Fan out to direct conversation participants (excluding the sender)
  if v_conv_kind = 'direct' then
    for r in (
      select cp.user_id
      from public.conversation_participants cp
      where cp.conversation_id = NEW.conversation_id
        and cp.user_id <> NEW.sender_id
    ) loop
      perform public.create_notification(
        p_org_id       => v_org_id,
        p_user_id      => r.user_id,
        p_kind         => v_kind,
        p_title        => v_title,
        p_body         => v_body,
        p_actor_id     => NEW.sender_id,
        p_related_type => 'conversation',
        p_related_id   => NEW.conversation_id,
        p_event_id     => 'msg:' || NEW.id::text,
        p_metadata     => jsonb_build_object(
          'conversation_id', NEW.conversation_id,
          'message_id', NEW.id
        )
      );
    end loop;

  -- Fan out to active team members (excluding the sender)
  elsif v_conv_kind = 'team' and v_team_id is not null then
    for r in (
      select tm.user_id
      from public.team_members tm
      where tm.team_id = v_team_id
        and tm.removed_at is null
        and tm.user_id <> NEW.sender_id
    ) loop
      perform public.create_notification(
        p_org_id       => v_org_id,
        p_user_id      => r.user_id,
        p_kind         => v_kind,
        p_title        => v_title,
        p_body         => v_body,
        p_actor_id     => NEW.sender_id,
        p_related_type => 'conversation',
        p_related_id   => NEW.conversation_id,
        p_event_id     => 'msg:' || NEW.id::text,
        p_metadata     => jsonb_build_object(
          'conversation_id', NEW.conversation_id,
          'message_id', NEW.id,
          'team_id', v_team_id
        )
      );
    end loop;
  end if;

  return NEW;
end;
$$;

-- Clean up any existing legacy raw call log notification records
delete from public.notifications
where kind in ('message', 'team_message')
  and (body like '{"event":%' or body like '{''event'':%');
