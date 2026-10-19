-- Module 12: actual Cal.com delivery exposed concurrent client creation.
-- Additive function only. Apply before the matching webhook application release.
-- No existing client/booking is merged, removed, or bulk updated by this migration.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function public.create_calcom_booking(
  p_org_id uuid, p_booking_uid text, p_attendee_email text, p_attendee_name text,
  p_company text, p_event_at timestamptz, p_title text, p_starts_at timestamptz,
  p_ends_at timestamptz, p_timezone text, p_notes text, p_team_id uuid, p_room_id text
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog set timezone='UTC' as $$
declare m public.meetings; c public.clients; normalized_email text; matches integer;
begin
  if p_org_id is null or coalesce(btrim(p_booking_uid),'')='' then
    raise exception 'Invalid booking identity.' using errcode='22023';
  end if;
  -- Serializes retries even when their attendee payload differs. This is a
  -- transaction-scoped database lock, shared across all application instances.
  perform pg_advisory_xact_lock(hashtextextended('rh-booking-create:'||p_org_id||':'||p_booking_uid,0));
  select * into m from public.meetings where org_id=p_org_id and booking_uid=p_booking_uid and meeting_type='client' for update;
  if found then
    if m.company_sync_pending then
      if p_company is null then raise exception 'Retry the original company-bearing event.' using errcode='40001'; end if;
      perform public.sync_calcom_booking_company(p_org_id,p_booking_uid,p_company,p_event_at);
    end if;
    return jsonb_build_object('outcome','duplicate','meetingId',m.id,'clientId',m.client_id);
  end if;
  if exists(select 1 from public.calcom_booking_aliases where org_id=p_org_id and booking_uid=p_booking_uid) then
    return jsonb_build_object('outcome','superseded');
  end if;
  normalized_email := lower(btrim(p_attendee_email));
  if coalesce(normalized_email,'')='' or length(normalized_email)>320 or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at
    or coalesce(btrim(p_room_id),'')='' then
    raise exception 'Invalid new booking.' using errcode='22023';
  end if;
  if p_timezone is not null and not exists(select 1 from pg_timezone_names where name=p_timezone) then
    raise exception 'Invalid timezone.' using errcode='22023';
  end if;
  if p_team_id is not null and not exists(select 1 from public.teams where id=p_team_id and org_id=p_org_id) then
    raise exception 'Booking team belongs to another organization.' using errcode='42501';
  end if;
  -- Different bookings arriving together must also share the same CRM client.
  perform pg_advisory_xact_lock(hashtextextended('rh-booking-client:'||p_org_id||':'||normalized_email,0));
  select count(*) into matches from public.clients where org_id=p_org_id and lower(btrim(clients.email))=normalized_email;
  if matches>1 then
    raise exception 'Existing duplicate CRM records require review.' using errcode='23505';
  end if;
  select * into c from public.clients where org_id=p_org_id and lower(btrim(clients.email))=normalized_email for update;
  if found then
    update public.clients set name=coalesce(nullif(btrim(p_attendee_name),''),name),
      email=normalized_email,last_activity_at=statement_timestamp() where id=c.id;
  else
    insert into public.clients(org_id,name,email,company_name)
      values(p_org_id,coalesce(nullif(btrim(p_attendee_name),''),'Unknown'),normalized_email,null) returning * into c;
  end if;
  insert into public.meetings(org_id,title,client_id,booking_uid,meeting_type,status,starts_at,ends_at,
    timezone,notes,room_id,team_id,company_sync_pending)
    values(p_org_id,coalesce(nullif(p_title,''),'Client Meeting'),c.id,p_booking_uid,'client','scheduled',p_starts_at,p_ends_at,
      coalesce(p_timezone,'UTC'),coalesce(p_notes,''),p_room_id,p_team_id,p_company is not null) returning * into m;
  -- Reserve the original UID immediately, so it remains recognizable during a
  -- concurrent UID rotation instead of looking like an unseen new booking.
  insert into public.calcom_booking_aliases(org_id,booking_uid,meeting_id) values(p_org_id,p_booking_uid,m.id);
  -- Failure here rolls back the new client, meeting and booking-email trigger
  -- effects as one transaction, leaving no orphan client for a retry.
  if p_company is not null then
    perform public.sync_calcom_booking_company(p_org_id,p_booking_uid,p_company,p_event_at);
  end if;
  return jsonb_build_object('outcome','created','meetingId',m.id,'clientId',c.id);
end;
$$;
revoke all on function public.create_calcom_booking(uuid,text,text,text,text,timestamptz,text,timestamptz,timestamptz,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.create_calcom_booking(uuid,text,text,text,text,timestamptz,text,timestamptz,timestamptz,text,text,uuid,text) to service_role;
commit;
