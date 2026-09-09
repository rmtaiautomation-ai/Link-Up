-- Robots Helper — Module 5, Phase 2
-- 19. Notification generation functions, triggers and read markers.
--
-- Implements:
--   1. public.create_notification() — SECURITY DEFINER notification generator
--      with preference checking and deduplication (spec §11, §14).
--   2. on_message_created_notify() trigger — automatic notification generation
--      when a message is sent to a direct conversation or team conversation (spec §16).
--   3. mark_notification_read() and mark_all_notifications_read() — read status (spec §6).

-- ---------------------------------------------------------------------------
-- 1. create_notification() — Safe generator
-- ---------------------------------------------------------------------------
create or replace function public.create_notification(
  p_org_id       uuid,
  p_user_id      uuid,
  p_kind         public.notification_kind,
  p_title        text,
  p_body         text default null,
  p_actor_id     uuid default null,
  p_related_type text default null,
  p_related_id   uuid default null,
  p_event_id     text default null,
  p_metadata     jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_prefs record;
  v_new_id uuid;
begin
  -- Check user notification preferences (spec §11, §12)
  select * into v_prefs
  from public.notification_preferences
  where user_id = p_user_id;

  if found then
    if (p_kind in ('message', 'team_message') and not v_prefs.messages) then
      return null;
    elsif (p_kind = 'meeting_soon' and not v_prefs.meeting_reminders) then
      return null;
    elsif (p_kind = 'client_booking' and not v_prefs.client_bookings) then
      return null;
    end if;
  end if;

  -- Insert with strict deduplication on (user_id, event_id)
  insert into public.notifications (
    org_id,
    user_id,
    kind,
    title,
    body,
    actor_id,
    related_type,
    related_id,
    event_id,
    metadata
  ) values (
    p_org_id,
    p_user_id,
    p_kind,
    p_title,
    p_body,
    p_actor_id,
    p_related_type,
    p_related_id,
    p_event_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (user_id, event_id) where event_id is not null do nothing
  returning id into v_new_id;

  return v_new_id;
end;
$$;

revoke execute on function public.create_notification(
  uuid, uuid, public.notification_kind, text, text, uuid, text, uuid, text, jsonb
) from public, anon;

grant execute on function public.create_notification(
  uuid, uuid, public.notification_kind, text, text, uuid, text, uuid, text, jsonb
) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. on_message_created_notify() — Real-time trigger on messages
-- ---------------------------------------------------------------------------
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

drop trigger if exists trg_messages_notify on public.messages;
create trigger trg_messages_notify
  after insert on public.messages
  for each row
  execute function public.on_message_created_notify();

-- ---------------------------------------------------------------------------
-- 3. Read status management (spec §6)
-- ---------------------------------------------------------------------------
create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_updated boolean := false;
begin
  update public.notifications
  set read_at = now()
  where id = p_notification_id
    and user_id = auth.uid()
    and read_at is null;

  v_updated := found;
  return v_updated;
end;
$$;

revoke execute on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_count integer;
begin
  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;
