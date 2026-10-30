-- Module 13 remaining acceptance: optional, company-specific booking identifiers.
-- Apply after 20261030000200. Additive storage/functions; no customer data rewrite,
-- Baserow write, source activation, schedule or provider call.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create table if not exists public.crm_baserow_booking_answers (
  meeting_id uuid primary key references public.meetings(id),org_id uuid not null references public.organizations(id),
  booking_uid text not null,event_at timestamptz not null,details jsonb not null,updated_at timestamptz not null default now(),
  check(jsonb_typeof(details)='object' and octet_length(details::text)<=2000)
);
alter table public.crm_baserow_booking_answers enable row level security;
revoke all on public.crm_baserow_booking_answers from public,anon,authenticated,service_role;
grant select on public.crm_baserow_booking_answers to service_role;
alter table public.crm_baserow_booking_intents add column if not exists company_phone text check(length(company_phone)<=100);
alter table public.crm_baserow_booking_intents add column if not exists company_email text check(length(company_email)<=320);
alter table public.crm_baserow_booking_intents add column if not exists identifiers_issue text check(identifiers_issue='invalid_identifiers');

create or replace function public.capture_crm_baserow_booking_intent(p_org_id uuid,p_meeting_id uuid,p_booking_change boolean default false)
returns boolean language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare m public.meetings; c public.clients; details jsonb;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found or m.meeting_type<>'client' or m.client_id is null or m.booking_uid is null
    or m.status not in ('scheduled','waiting','in_progress') or m.ended_at is not null or m.company_sync_pending then return false; end if;
  if not exists(select 1 from public.crm_baserow_sources s where s.org_id=m.org_id and s.enabled and m.created_at>=s.starts_at) then return false; end if;
  select * into c from public.clients where id=m.client_id and org_id=m.org_id for update;
  if not found or c.is_archived or exists(select 1 from public.crm_baserow_sources s where s.org_id=m.org_id and s.enabled and c.id=any(s.protected_client_ids))
    or (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then return false; end if;
  select a.details into details from public.crm_baserow_booking_answers a where a.meeting_id=m.id and a.org_id=m.org_id;
  insert into public.crm_baserow_booking_intents(meeting_id,org_id,client_id,company_name,company_phone,company_email,identifiers_issue,issue_code)
    values(m.id,m.org_id,c.id,public.crm_baserow_booking_name(c.company_name),details->>'companyPhone',details->>'companyEmail',details->>'issue',
      case when length(c.company_name)>300 or c.company_name ~ '[[:cntrl:]]' then 'invalid_company' else null end)
    on conflict(meeting_id) do update set company_name=excluded.company_name,revision=crm_baserow_booking_intents.revision+1,
      issue_code=excluded.issue_code,company_phone=excluded.company_phone,company_email=excluded.company_email,identifiers_issue=excluded.identifiers_issue,job_id=null,updated_at=statement_timestamp()
    where crm_baserow_booking_intents.org_id=excluded.org_id and crm_baserow_booking_intents.client_id=excluded.client_id
      -- A recovery scan must not replace an earlier meeting's Company answer
      -- with another booking's value from the shared contact row.
      and (p_booking_change or (select count(*) from public.crm_baserow_booking_intents saved where saved.client_id=c.id)<=1)
      and (crm_baserow_booking_intents.company_name is distinct from excluded.company_name
        or crm_baserow_booking_intents.issue_code is distinct from excluded.issue_code
        or (crm_baserow_booking_intents.company_phone,crm_baserow_booking_intents.company_email,crm_baserow_booking_intents.identifiers_issue)
          is distinct from (excluded.company_phone,excluded.company_email,excluded.identifiers_issue));
  return true;
end;
$$;

-- Called only inside the booking wrappers below, after the existing booking
-- transaction has accepted the event. Stale UID/timestamp payloads cannot replace
-- current answers. Invalid optional identifiers flag review without failing booking.
create or replace function public.record_crm_baserow_booking_answers(p_org_id uuid,p_meeting_id uuid,p_booking_uid text,p_event_at timestamptz,p_details jsonb)
returns void language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; previous public.crm_baserow_booking_answers; value jsonb;
begin
  if p_details is null or p_details='{}'::jsonb or p_event_at is null then return; end if;
  if jsonb_typeof(p_details)<>'object' or p_details-array['companyPhone','companyEmail','issue']<>'{}'::jsonb
    or octet_length(p_details::text)>2000
    or (p_details?'companyPhone' and (jsonb_typeof(p_details->'companyPhone') not in ('string','null') or length(p_details->>'companyPhone')>100))
    or (p_details?'companyEmail' and (jsonb_typeof(p_details->'companyEmail') not in ('string','null') or length(p_details->>'companyEmail')>320))
    or (p_details?'issue' and p_details->>'issue' is distinct from 'invalid_identifiers') then raise exception 'Invalid company identifiers.' using errcode='22023'; end if;
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found or m.meeting_type<>'client' or m.booking_uid<>p_booking_uid or m.status not in ('scheduled','waiting','in_progress') or m.ended_at is not null
    or m.calcom_last_event_at>p_event_at or exists(select 1 from public.clients c where c.id=m.client_id and c.org_id=m.org_id and c.company_booking_event_at>p_event_at) then return; end if;
  select * into previous from public.crm_baserow_booking_answers where meeting_id=m.id for update;
  if previous.meeting_id is not null and (previous.org_id<>m.org_id or previous.event_at>p_event_at) then return; end if;
  value:=(coalesce(previous.details,'{}'::jsonb)-'issue')||p_details;
  if previous.event_at=p_event_at and (previous.details||p_details) is distinct from previous.details then
    value:=jsonb_build_object('companyPhone',null,'companyEmail',null,'issue','invalid_identifiers');
  end if;
  insert into public.crm_baserow_booking_answers(meeting_id,org_id,booking_uid,event_at,details)
    values(m.id,m.org_id,p_booking_uid,p_event_at,value)
    on conflict(meeting_id) do update set booking_uid=excluded.booking_uid,event_at=excluded.event_at,details=excluded.details,updated_at=now();
  -- Preserve the accepted booking and raw answers even if the optional queue
  -- capture is temporarily unavailable. Reconciliation reads these saved answers.
  begin
    perform public.capture_crm_baserow_booking_intent(m.org_id,m.id,true);
  exception when others then null;
  end;
end;
$$;

create or replace function public.create_calcom_booking_with_company_details(
  p_org_id uuid,p_booking_uid text,p_attendee_email text,p_attendee_name text,p_company text,p_event_at timestamptz,p_title text,
  p_starts_at timestamptz,p_ends_at timestamptz,p_timezone text,p_notes text,p_team_id uuid,p_room_id text,p_details jsonb
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare result jsonb;
begin
  result:=public.create_calcom_booking(p_org_id,p_booking_uid,p_attendee_email,p_attendee_name,p_company,p_event_at,p_title,p_starts_at,p_ends_at,p_timezone,p_notes,p_team_id,p_room_id);
  if result->>'outcome' in ('created','duplicate') then
    perform public.record_crm_baserow_booking_answers(p_org_id,(result->>'meetingId')::uuid,p_booking_uid,p_event_at,p_details);
  end if;
  return result;
end;
$$;
create or replace function public.apply_calcom_booking_change_with_company_details(
  p_org_id uuid,p_event text,p_booking_uid text,p_previous_uid text,p_starts_at timestamptz,p_ends_at timestamptz,p_company text,p_event_at timestamptz,p_timezone text,p_details jsonb
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare result jsonb;
begin
  result:=public.apply_calcom_booking_change(p_org_id,p_event,p_booking_uid,p_previous_uid,p_starts_at,p_ends_at,p_company,p_event_at,p_timezone);
  if p_event='BOOKING_RESCHEDULED' and result->>'outcome' in ('applied','duplicate') then
    perform public.record_crm_baserow_booking_answers(p_org_id,(result->>'meetingId')::uuid,p_booking_uid,p_event_at,p_details);
  end if;
  return result;
end;
$$;

create or replace function public.prepare_crm_baserow_booking_work(p_org_id uuid,p_meeting_id uuid,p_source_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare m public.meetings; c public.clients; s public.crm_baserow_sources;
  i public.crm_baserow_booking_intents; l public.crm_client_company_links; j public.crm_baserow_jobs;
  company_revision bigint; fingerprint text; work_kind text;
begin
  if not public.capture_crm_baserow_booking_intent(p_org_id,p_meeting_id) then return null; end if;
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id;
  select * into c from public.clients where id=m.client_id and org_id=p_org_id;
  select * into s from public.crm_baserow_sources where id=p_source_id and org_id=p_org_id for share;
  if not found or not s.enabled or s.schema_hash is null or m.created_at<s.starts_at or c.id=any(s.protected_client_ids) then return null; end if;
  select * into i from public.crm_baserow_booking_intents where meeting_id=m.id for update;
  if i.issue_code is not null then return null; end if;
  select * into j from public.crm_baserow_jobs where id=i.job_id;
  if j.id is not null and j.source_id=s.id and j.expected_source_revision=s.revision and j.status<>'cancelled' then return j.id; end if;
  insert into public.crm_client_company_links(client_id,org_id,source_id) values(c.id,c.org_id,s.id) on conflict(client_id) do nothing;
  select * into l from public.crm_client_company_links where client_id=c.id for update;
  if l.source_id<>s.id then return null; end if;
  if l.company_id is not null then
    select revision into company_revision from public.crm_company_profiles where id=l.company_id and org_id=p_org_id and source_id=s.id;
  end if;
  work_kind:=case when l.company_id is null then 'match' else 'refresh' end;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array('booking-v2',m.id,i.revision,i.company_name,i.company_phone,i.company_email,i.identifiers_issue,s.revision,s.mapping_version,l.revision,company_revision,
    case when j.status='cancelled' then j.id else null end)::text,'UTF8')),'hex');
  insert into public.crm_baserow_jobs(org_id,source_id,client_id,company_id,meeting_id,kind,input_hash,
    expected_source_revision,expected_link_revision,expected_company_revision,booking_intent_revision,input)
    values(c.org_id,s.id,c.id,l.company_id,m.id,work_kind,fingerprint,s.revision,l.revision,company_revision,i.revision,
      (jsonb_build_object('companyName',i.company_name)||jsonb_strip_nulls(jsonb_build_object('companyPhone',i.company_phone,'companyEmail',i.company_email,'identifiersIssue',i.identifiers_issue)))) on conflict(org_id,source_id,target_key,kind,input_hash) do nothing;
  select * into j from public.crm_baserow_jobs where org_id=p_org_id and source_id=s.id and input_hash=fingerprint
    and meeting_id=m.id and kind=work_kind;
  update public.crm_baserow_booking_intents set job_id=j.id where meeting_id=m.id;
  return j.id;
end;
$$;

create or replace function public.crm_baserow_job_current(j public.crm_baserow_jobs)
returns boolean language sql stable security definer set search_path=public,pg_catalog as $$
  select exists(select 1 from public.crm_baserow_sources s
    join public.clients c on c.id=j.client_id and c.org_id=s.org_id
    join public.crm_client_company_links l on l.client_id=c.id and l.org_id=s.org_id and l.source_id=s.id
    join public.meetings m on m.id=j.meeting_id and m.org_id=s.org_id and m.client_id=c.id
    join public.crm_baserow_booking_intents i on i.meeting_id=m.id and i.org_id=s.org_id and i.client_id=c.id
    where s.id=j.source_id and s.org_id=j.org_id and s.enabled and s.revision=j.expected_source_revision
      and l.revision=j.expected_link_revision and not c.is_archived and not c.id=any(s.protected_client_ids)
      and (select count(*) from public.clients x where x.org_id=c.org_id and lower(btrim(x.email))=lower(btrim(c.email)))<=1
      and m.meeting_type='client' and m.booking_uid is not null and m.created_at>=s.starts_at
      and m.status in ('scheduled','waiting','in_progress') and m.ended_at is null and not m.company_sync_pending
      and i.revision=j.booking_intent_revision and i.job_id=j.id
      and (public.crm_baserow_company_name_key(i.company_name)=public.crm_baserow_company_name_key(c.company_name)
        or exists(select 1 from public.crm_baserow_booking_intents saved where saved.org_id=j.org_id and saved.client_id=j.client_id
          and public.crm_baserow_company_name_key(saved.company_name)<>public.crm_baserow_company_name_key(i.company_name)))
      and j.input=(jsonb_build_object('companyName',i.company_name)||jsonb_strip_nulls(jsonb_build_object('companyPhone',i.company_phone,'companyEmail',i.company_email,'identifiersIssue',i.identifiers_issue)))
      and (j.company_id is null or (l.company_id=j.company_id and exists(select 1 from public.crm_company_profiles p
        where p.id=j.company_id and p.org_id=s.org_id and p.source_id=s.id and p.revision=j.expected_company_revision))))
$$;

revoke all on function public.record_crm_baserow_booking_answers(uuid,uuid,text,timestamptz,jsonb),
 public.create_calcom_booking_with_company_details(uuid,text,text,text,text,timestamptz,text,timestamptz,timestamptz,text,text,uuid,text,jsonb),
 public.apply_calcom_booking_change_with_company_details(uuid,text,text,text,timestamptz,timestamptz,text,timestamptz,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.create_calcom_booking_with_company_details(uuid,text,text,text,text,timestamptz,text,timestamptz,timestamptz,text,text,uuid,text,jsonb),
 public.apply_calcom_booking_change_with_company_details(uuid,text,text,text,timestamptz,timestamptz,text,timestamptz,text,jsonb) to service_role;
-- Version extractive sentence selection to invalidate older excerpt caches.
create or replace function public.crm_profile_input_hash(p public.crm_company_profiles)
returns text language sql immutable set search_path=pg_catalog as $$
  select encode(sha256(convert_to(jsonb_build_array('source-summary-v2',p.source_row_id,p.mapping_version,p.imported_prepared_summary,p.imported_about_text,p.imported_website_url)::text,'UTF8')),'hex')
$$;

create or replace function public.queue_crm_company_profile(p_client_id uuid,p_actor uuid)
returns uuid language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare c public.clients;s public.crm_baserow_sources;l public.crm_client_company_links;p public.crm_company_profiles;
  m public.meetings;previous public.crm_baserow_jobs;fingerprint text;new_id uuid;
begin
  select * into c from public.clients where id=p_client_id for update;
  if not found then return null;end if;
  select * into l from public.crm_client_company_links where client_id=c.id;
  select * into s from public.crm_baserow_sources where id=l.source_id and org_id=c.org_id for share;
  if s.id is null or not s.enabled or not s.profiles_enabled or c.is_archived or c.id=any(s.protected_client_ids)
    or (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then return null;end if;
  if p_actor is not null and not public.crm_baserow_actor_can_manage(p_actor,c.id) then raise exception 'Client access required.' using errcode='42501';end if;
  select * into l from public.crm_client_company_links where client_id=c.id for update;
  if l.company_id is null or l.booking_review_required then return null;end if;
  if p_actor is null then
    select * into m from public.meetings where org_id=c.org_id and client_id=c.id and meeting_type='client' and booking_uid is not null
      and created_at>=s.starts_at and status in ('scheduled','waiting','in_progress') and ended_at is null order by created_at desc,id limit 1;
    if m.id is null then return null;end if;
  end if;
  select * into p from public.crm_company_profiles where id=l.company_id and org_id=c.org_id for update;
  select * into previous from public.crm_baserow_jobs where org_id=c.org_id and source_id=s.id and company_id=p.id and kind='profile'
    order by created_at desc,id desc limit 1;
  if previous.id is not null and previous.status in ('pending','retry','processing') and public.crm_profile_job_current(previous) then return previous.id;end if;
  if previous.created_at>now()-interval '10 seconds' and p_actor is not null then raise exception 'Wait briefly before refreshing the profile.' using errcode='PT409';end if;
  update public.crm_company_profiles set profile_status='pending',profile_attempted_at=now(),profile_error_code=null where id=p.id returning * into p;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array('profile-v1',c.id,s.revision,l.revision,p.revision,p_actor,previous.id)::text,'UTF8')),'hex');
  insert into public.crm_baserow_jobs(org_id,source_id,client_id,company_id,meeting_id,kind,input_hash,expected_source_revision,expected_link_revision,expected_company_revision,input,requested_by)
    values(c.org_id,s.id,c.id,p.id,m.id,'profile',fingerprint,s.revision,l.revision,p.revision,jsonb_build_object('profileVersion','source-summary-v2'),p_actor) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.finish_crm_company_profile(p_org_id uuid,p_job_id uuid,p_lease_id uuid,p_status text,p_result jsonb default null,p_error text default null,p_retry_seconds integer default 60,p_reused boolean default false)
returns text language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare j public.crm_baserow_jobs;p public.crm_company_profiles;final_status text;url text;retrieved timestamptz;
begin
  if p_status is null or p_status not in ('current','unavailable','failed','retry') or p_reused is null or p_retry_seconds is null or p_retry_seconds not between 1 and 3600
    or (p_error is not null and p_error !~ '^[a-z0-9_]{1,64}$') then raise exception 'Invalid profile result.' using errcode='22023';end if;
  j:=public.lock_crm_baserow_job(p_org_id,p_job_id);
  if j.id is null or j.status<>'processing' or j.lease_id is distinct from p_lease_id or j.lease_until<=now() then return 'lease_lost';end if;
  if not public.crm_profile_job_current(j) then
    update public.crm_baserow_jobs set status='cancelled',error_code='stale_state',lease_id=null,lease_until=null where id=j.id;return 'cancelled';end if;
  select * into p from public.crm_company_profiles where id=j.company_id for update;
  final_status:=case when p_status='retry' and j.attempts<8 then 'retry' when p_status='retry' then 'failed' when p_status='current' then 'completed' else 'failed' end;
  if p_status='current' then
    if p_result is null or jsonb_typeof(p_result)<>'object' or p_result-array['summary','sourceKind','sourceUrl','sourceUrls','contentHash','generatorVersion','excerptKind','extracts']<>'{}'::jsonb
      or jsonb_typeof(p_result->'summary') is distinct from 'string' or length(p_result->>'summary') not between 120 and 1600
      or coalesce(p_result->>'sourceKind','') not in ('baserow','website') or coalesce(p_result->>'excerptKind','') not in ('prepared_summary','source_excerpt')
      or coalesce(p_result->>'generatorVersion','')<>'source-summary-v2' or coalesce(p_result->>'contentHash','') !~ '^[a-f0-9]{64}$'
      or jsonb_typeof(p_result->'sourceUrls') is distinct from 'array' or jsonb_array_length(p_result->'sourceUrls')>3
      or jsonb_typeof(p_result->'extracts') is distinct from 'array' or jsonb_array_length(p_result->'extracts') not between 1 and 3
      or octet_length(p_result::text)>60000 then raise exception 'Invalid sourced profile.' using errcode='22023';end if;
    if p_result->>'sourceKind'='website' and (coalesce(p_result->>'sourceUrl','') !~ '^https://[^/@?#]+/[^?#]*$'
      or not (p_result->'sourceUrls') @> jsonb_build_array(p_result->>'sourceUrl')) then raise exception 'Invalid website provenance.' using errcode='22023';end if;
    if p_result->>'sourceKind'='baserow' and ((p_result->>'sourceUrl') is not null or p_result->'sourceUrls'<>'[]'::jsonb) then raise exception 'Invalid source provenance.' using errcode='22023';end if;
    for url in select jsonb_array_elements_text(p_result->'sourceUrls') loop
      if url !~ '^https://[^/@?#]+/[^?#]*$' or length(url)>2048 then raise exception 'Invalid source URL.' using errcode='22023';end if;end loop;
    if p_reused then
      select created_at into retrieved from public.crm_company_profile_cache where company_id=p.id and input_hash=public.crm_profile_input_hash(p) and result=p_result and expires_at>now();
      if retrieved is null then raise exception 'Cached profile expired or changed.' using errcode='PT409';end if;
    else
      retrieved:=now();
      insert into public.crm_company_profile_cache(company_id,org_id,source_id,input_hash,result,expires_at)
        values(p.id,p.org_id,p.source_id,public.crm_profile_input_hash(p),p_result,now()+interval '7 days')
        on conflict(company_id) do update set input_hash=excluded.input_hash,result=excluded.result,expires_at=excluded.expires_at,created_at=now();
    end if;
    update public.crm_company_profiles set profile_summary=p_result->>'summary',profile_source_url=p_result->>'sourceUrl',profile_source_urls=p_result->'sourceUrls',
      profile_source_kind=p_result->>'sourceKind',profile_content_hash=p_result->>'contentHash',profile_generator_version=p_result->>'generatorVersion',
      profile_excerpt_kind=p_result->>'excerptKind',profile_status='current',profile_attempted_at=now(),profile_retrieved_at=retrieved,profile_error_code=null where id=p.id;
  elsif final_status='failed' then
    update public.crm_company_profiles set profile_status=case when p_status='unavailable' then 'unavailable' else 'failed' end,profile_attempted_at=now(),profile_error_code=p_error where id=p.id;
  end if;
  update public.crm_baserow_jobs set status=final_status,error_code=p_error,lease_id=null,lease_until=null,
    next_attempt_at=case when final_status='retry' then now()+make_interval(secs=>p_retry_seconds) else next_attempt_at end where id=j.id;
  insert into public.audit_log(org_id,actor_user_id,action,target_type,target_id,metadata) values(j.org_id,j.requested_by,'crm.company_profile_finished','client',j.client_id,
    jsonb_build_object('jobId',j.id,'status',final_status,'errorCode',p_error,'sourceKind',p_result->>'sourceKind','generatorVersion','source-summary-v2'));
  return final_status;
end;
$$;
commit;
