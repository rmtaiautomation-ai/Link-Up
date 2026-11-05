-- Module 13 final review: separate optional company location and phone/city policy.
-- Compatible additive storage; does not activate, backfill, rematch or switch sources.
-- Apply with the compatible application release; new jobs carry an explicit policy.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create or replace function public.crm_baserow_identifiers_valid(p jsonb)
returns boolean language plpgsql immutable set search_path=pg_catalog as $$
declare key text;item jsonb;max_length integer;
begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>3000 or p-array['companyPhone','companyEmail','companyCity','companyRegion','companyCountry','issues','issue']<>'{}'::jsonb then return false;end if;
 foreach key in array array['companyPhone','companyEmail','companyCity','companyRegion','companyCountry'] loop
  if p?key then
   item:=p->key;max_length:=case key when 'companyPhone' then 100 when 'companyEmail' then 320 when 'companyCountry' then 2 else 300 end;
   if jsonb_typeof(item) not in ('null','string') or length(p->>key)>max_length or p->>key ~ '[[:cntrl:]]' then return false;end if;
   if key='companyCountry' and p->>key is not null and p->>key !~ '^[A-Z]{2}$' then return false;end if;
  end if;
 end loop;
 if p?'issue' and p->>'issue' is distinct from 'invalid_identifiers' then return false;end if;
 if p?'issues' then
  if jsonb_typeof(p->'issues')<>'object' or (p->'issues')-array['companyPhone','companyEmail','companyCity','companyRegion','companyCountry']<>'{}'::jsonb then return false;end if;
  for key,item in select * from jsonb_each(p->'issues') loop
   if not (p?key) or jsonb_typeof(item)<>'string' or item#>>'{}' not in ('invalid','conflicting') then return false;end if;
  end loop;
 end if;
 return true;
end;
$$;
alter table public.crm_baserow_booking_intents add column if not exists company_city text check(length(company_city)<=300),
 add column if not exists company_region text check(length(company_region)<=300),
 add column if not exists company_country text check(company_country ~ '^[A-Z]{2}$'),
 add column if not exists identifier_issues jsonb not null default '{}'::jsonb check(jsonb_typeof(identifier_issues)='object');
alter table public.crm_baserow_manual_requests add column if not exists verification_input jsonb;
alter table public.crm_baserow_sources add column if not exists matching_policy text not null default 'legacy-name-phone-email-v1'
 check(matching_policy in ('legacy-name-phone-email-v1','company-name-phone-city-v1'));
-- Leave the existing policy active until compatible code and release checks pass.
-- Expand the method check; historical values and rows are preserved.
alter table public.crm_client_company_links drop constraint crm_client_company_links_match_method_check;
alter table public.crm_client_company_links add constraint crm_client_company_links_match_method_check
 check(match_method in ('unique_name','company_phone','company_email','company_phone_city','manual'));

create or replace function public.crm_baserow_policy_input(i public.crm_baserow_booking_intents)
returns jsonb language sql immutable set search_path=pg_catalog as $$
 select jsonb_build_object('companyName',i.company_name,'policyVersion','company-name-phone-city-v1')||
 jsonb_strip_nulls(jsonb_build_object('companyPhone',i.company_phone,'companyEmail',i.company_email,'companyCity',i.company_city,
 'companyRegion',i.company_region,'companyCountry',i.company_country,'identifiersIssue',i.identifiers_issue))||
 case when i.identifier_issues='{}'::jsonb then '{}'::jsonb else jsonb_build_object('identifierIssues',i.identifier_issues) end
$$;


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
  insert into public.crm_baserow_booking_intents(meeting_id,org_id,client_id,company_name,company_phone,company_email,company_city,company_region,company_country,identifier_issues,identifiers_issue,issue_code)
    values(m.id,m.org_id,c.id,public.crm_baserow_booking_name(c.company_name),details->>'companyPhone',details->>'companyEmail',details->>'companyCity',details->>'companyRegion',details->>'companyCountry',coalesce(details->'issues','{}'::jsonb),details->>'issue',
      case when length(c.company_name)>300 or c.company_name ~ '[[:cntrl:]]' then 'invalid_company' else null end)
    on conflict(meeting_id) do update set company_name=excluded.company_name,revision=crm_baserow_booking_intents.revision+1,
      issue_code=excluded.issue_code,company_phone=excluded.company_phone,company_email=excluded.company_email,company_city=excluded.company_city,company_region=excluded.company_region,company_country=excluded.company_country,identifier_issues=excluded.identifier_issues,identifiers_issue=excluded.identifiers_issue,job_id=null,updated_at=statement_timestamp()
    where crm_baserow_booking_intents.org_id=excluded.org_id and crm_baserow_booking_intents.client_id=excluded.client_id
      -- A recovery scan must not replace an earlier meeting's Company answer
      -- with another booking's value from the shared contact row.
      and (p_booking_change or (select count(*) from public.crm_baserow_booking_intents saved where saved.client_id=c.id)<=1)
      and (crm_baserow_booking_intents.company_name is distinct from excluded.company_name
        or crm_baserow_booking_intents.issue_code is distinct from excluded.issue_code
        or (crm_baserow_booking_intents.company_phone,crm_baserow_booking_intents.company_email,crm_baserow_booking_intents.company_city,crm_baserow_booking_intents.company_region,crm_baserow_booking_intents.company_country,crm_baserow_booking_intents.identifier_issues,crm_baserow_booking_intents.identifiers_issue)
          is distinct from (excluded.company_phone,excluded.company_email,excluded.company_city,excluded.company_region,excluded.company_country,excluded.identifier_issues,excluded.identifiers_issue));
  return true;
end;
$$;

create or replace function public.record_crm_baserow_booking_answers(p_org_id uuid,p_meeting_id uuid,p_booking_uid text,p_event_at timestamptz,p_details jsonb)
returns void language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings;previous public.crm_baserow_booking_answers;value jsonb;issues jsonb;key text;
begin
 if p_details is null or p_details='{}'::jsonb or p_event_at is null then return;end if;
 if not public.crm_baserow_identifiers_valid(p_details) then raise exception 'Invalid company identifiers.' using errcode='22023';end if;
 select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
 if not found or m.meeting_type<>'client' or m.booking_uid<>p_booking_uid or m.status not in ('scheduled','waiting','in_progress') or m.ended_at is not null
  or m.calcom_last_event_at>p_event_at or exists(select 1 from public.clients c where c.id=m.client_id and c.org_id=m.org_id and c.company_booking_event_at>p_event_at) then return;end if;
 select * into previous from public.crm_baserow_booking_answers where meeting_id=m.id for update;
 if previous.meeting_id is not null and (previous.org_id<>m.org_id or previous.event_at>p_event_at) then return;end if;
 value:=(coalesce(previous.details,'{}'::jsonb)-'issue'-'issues')||(p_details-'issues');issues:=coalesce(previous.details->'issues','{}'::jsonb);
 foreach key in array array['companyPhone','companyEmail','companyCity','companyRegion','companyCountry'] loop
  if p_details?key then
   issues:=issues-key;
   if previous.event_at=p_event_at and previous.details->key is distinct from p_details->key then
    value:=value||jsonb_build_object(key,null);issues:=issues||jsonb_build_object(key,'conflicting');
   elsif (p_details->'issues')?key then issues:=issues||jsonb_build_object(key,p_details#>>array['issues',key]);end if;
  end if;
 end loop;
 if issues<>'{}'::jsonb then value:=value||jsonb_build_object('issues',issues);end if;
 -- Retain old global-invalid state until a company phone/location answer is corrected.
 if previous.details->>'issue'='invalid_identifiers' and not (p_details?|array['companyPhone','companyCity','companyRegion','companyCountry']) then value:=value||jsonb_build_object('issue','invalid_identifiers');end if;
 insert into public.crm_baserow_booking_answers(meeting_id,org_id,booking_uid,event_at,details) values(m.id,m.org_id,p_booking_uid,p_event_at,value)
  on conflict(meeting_id) do update set booking_uid=excluded.booking_uid,event_at=excluded.event_at,details=excluded.details,updated_at=now();
 begin perform public.capture_crm_baserow_booking_intent(m.org_id,m.id,true);exception when others then null;end;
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
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(s.matching_policy,m.id,i.revision,i.company_name,i.company_phone,i.company_email,i.company_city,i.company_region,i.company_country,i.identifier_issues,i.identifiers_issue,s.revision,s.mapping_version,l.revision,company_revision,
    case when j.status='cancelled' then j.id else null end)::text,'UTF8')),'hex');
  insert into public.crm_baserow_jobs(org_id,source_id,client_id,company_id,meeting_id,kind,input_hash,
    expected_source_revision,expected_link_revision,expected_company_revision,booking_intent_revision,input)
    values(c.org_id,s.id,c.id,l.company_id,m.id,work_kind,fingerprint,s.revision,l.revision,company_revision,i.revision,
      (case when s.matching_policy='company-name-phone-city-v1' then public.crm_baserow_policy_input(i) else (jsonb_build_object('companyName',i.company_name)||jsonb_strip_nulls(jsonb_build_object('companyPhone',i.company_phone,'companyEmail',i.company_email,'identifiersIssue',i.identifiers_issue))) end)) on conflict(org_id,source_id,target_key,kind,input_hash) do nothing;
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
      and ((j.input->>'policyVersion'='company-name-phone-city-v1' and j.input=public.crm_baserow_policy_input(i)) or (not (j.input?'policyVersion') and j.input=(jsonb_build_object('companyName',i.company_name)||jsonb_strip_nulls(jsonb_build_object('companyPhone',i.company_phone,'companyEmail',i.company_email,'identifiersIssue',i.identifiers_issue)))))
      and (j.company_id is null or (l.company_id=j.company_id and exists(select 1 from public.crm_company_profiles p
        where p.id=j.company_id and p.org_id=s.org_id and p.source_id=s.id and p.revision=j.expected_company_revision))))
$$;

create or replace function public.finish_crm_baserow_job(p_org_id uuid,p_job_id uuid,p_lease_id uuid,p_outcome text,
  p_result jsonb default null,p_error text default null,p_retry_seconds integer default 60)
returns text language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare j public.crm_baserow_jobs; l public.crm_client_company_links; profile public.crm_company_profiles;
  s public.crm_baserow_sources; candidate_ids bigint[]; method text; final_status text;
begin
  if p_outcome is null or p_outcome not in ('linked','not_matched','review_required','retry','failed')
    or (p_error is not null and p_error !~ '^[a-z0-9_]{1,64}$') or p_retry_seconds is null or p_retry_seconds not between 1 and 3600 then
    raise exception 'Invalid enrichment outcome.' using errcode='22023'; end if;
  j:=public.lock_crm_baserow_job(p_org_id,p_job_id);
  if j.id is null or j.status<>'processing' or j.lease_id is distinct from p_lease_id or j.lease_until<=now() then return 'lease_lost'; end if;
  if not public.crm_baserow_job_current(j) then
    update public.crm_baserow_jobs set status='cancelled',error_code='stale_state',lease_id=null,lease_until=null where id=j.id;
    return 'cancelled';
  end if;
  select * into l from public.crm_client_company_links where client_id=j.client_id;
  select * into s from public.crm_baserow_sources where id=j.source_id;
  if p_outcome='linked' and public.crm_baserow_job_company_conflict(j) then
    p_outcome:='review_required';p_error:='company_changed';p_result:=jsonb_build_object('candidateIds',
      case when j.company_id is null then '[]'::jsonb else jsonb_build_array((select source_row_id from public.crm_company_profiles where id=j.company_id)) end);
  end if;
  final_status:=case p_outcome when 'linked' then 'completed' when 'not_matched' then 'completed'
    when 'retry' then case when j.attempts<8 then 'retry' else 'failed' end else p_outcome end;
  if p_outcome='linked' then
    if not public.crm_baserow_import_valid(p_result->'import') or p_result-array['import','method']<>'{}'::jsonb then
      raise exception 'Invalid mapped import.' using errcode='22023'; end if;
    method:=p_result->>'method';
    if method is null or method not in ('unique_name','company_phone','company_email','company_phone_city','manual')
      or (j.kind='match' and method='manual')
      or (j.kind='match' and j.input->>'policyVersion'='company-name-phone-city-v1' and (method not in ('company_phone','company_phone_city') or coalesce(j.input->>'companyPhone','')='' or coalesce(j.input->'identifierIssues','{}'::jsonb)-'companyEmail'<>'{}'::jsonb or (method='company_phone_city' and coalesce(j.input->>'companyCity','')=''))) or (j.kind='refresh' and method is distinct from l.match_method)
      or (p_result#>>'{import,mappingVersion}')::integer<>s.mapping_version then raise exception 'Invalid import method/version.' using errcode='22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('crm-company:'||j.source_id||':'||(p_result#>>'{import,rowId}'),0));
    select * into profile from public.crm_company_profiles where org_id=j.org_id and source_id=j.source_id
      and source_row_id=(p_result#>>'{import,rowId}')::bigint for update;
    if coalesce(profile.revision,0)<>(p_result#>>'{import,observedRevision}')::bigint or
      (j.company_id is not null and profile.id is distinct from j.company_id) then
      update public.crm_baserow_jobs set status='cancelled',error_code='company_changed',lease_id=null,lease_until=null where id=j.id;
      return 'cancelled';
    end if;
    if profile.id is null then
      insert into public.crm_company_profiles(org_id,source_id,source_row_id,imported_company_name)
        values(j.org_id,j.source_id,(p_result#>>'{import,rowId}')::bigint,p_result#>>'{import,name}') returning * into profile;
    end if;
    update public.crm_company_profiles set imported_company_name=p_result#>>'{import,name}',imported_company_phone=p_result#>>'{import,phone}',
      imported_research_email=p_result#>>'{import,researchEmail}',imported_owner_first_name=p_result#>>'{import,ownerFirstName}',
      imported_owner_last_name=p_result#>>'{import,ownerLastName}',imported_city=p_result#>>'{import,city}',imported_region=p_result#>>'{import,region}',
      imported_country=p_result#>>'{import,country}',imported_website_url=p_result#>>'{import,website}',imported_website_domain=p_result#>>'{import,domain}',
      imported_industry=p_result#>>'{import,industry}',imported_sub_industry=p_result#>>'{import,subIndustry}',
      imported_prepared_summary=p_result#>>'{import,preparedSummary}',imported_contacts=p_result#>'{import,contacts}',
      imported_outreach=p_result#>'{import,outreach}',imported_activities=p_result#>'{import,activities}',imported_extra=p_result#>'{import,extra}',
      source_content_hash=p_result#>>'{import,contentHash}',mapping_version=s.mapping_version,
      sync_status='current',sync_attempted_at=now(),last_synced_at=now(),sync_error_code=null where id=profile.id;
    update public.crm_client_company_links set company_id=profile.id,match_status='linked',match_method=method,
      candidate_row_ids='{}',booking_review_required=false,match_input_hash=j.input_hash,linked_at=coalesce(linked_at,now()) where client_id=j.client_id;
  elsif p_outcome in ('not_matched','review_required') then
    if j.company_id is not null and not (j.kind='refresh' and p_outcome='review_required' and p_error='company_changed') then
      raise exception 'Established source identity cannot be replaced automatically.' using errcode='PT409'; end if;
    if p_result is null or jsonb_typeof(p_result->'candidateIds') is distinct from 'array'
      or jsonb_array_length(p_result->'candidateIds')>100 or p_result-array['candidateIds']<>'{}'::jsonb
      or exists(select 1 from jsonb_array_elements_text(p_result->'candidateIds') v where v !~ '^[1-9][0-9]{0,14}$') then raise exception 'Invalid candidates.' using errcode='22023'; end if;
    select coalesce(array_agg(value::bigint),'{}') into candidate_ids from jsonb_array_elements_text(p_result->'candidateIds');
    if p_outcome='not_matched' and cardinality(candidate_ids)>0 then raise exception 'Invalid no-match result.' using errcode='22023'; end if;
    if j.company_id is not null then
      -- A contact can book for another company. Keep the established company,
      -- imported history and corrections until an authorized explicit selection.
      update public.crm_client_company_links set booking_review_required=true,candidate_row_ids=candidate_ids,match_input_hash=j.input_hash where client_id=j.client_id;
    else
      update public.crm_client_company_links set match_status=p_outcome,candidate_row_ids=candidate_ids,match_input_hash=j.input_hash where client_id=j.client_id;
    end if;
  elsif final_status='failed' then
    if j.company_id is null then update public.crm_client_company_links set match_status='failed',match_input_hash=j.input_hash where client_id=j.client_id;
    else update public.crm_company_profiles set sync_status=case when p_error='source_missing' then 'source_missing' when p_error='schema_changed' then 'schema_changed' else 'failed' end,
      sync_error_code=p_error,sync_attempted_at=now() where id=j.company_id; end if;
  end if;
  update public.crm_baserow_jobs set status=final_status,lease_id=null,lease_until=null,error_code=p_error,
    next_attempt_at=case when final_status='retry' then now()+make_interval(secs=>p_retry_seconds) else next_attempt_at end where id=j.id;
  insert into public.audit_log(org_id,actor_user_id,action,target_type,target_id,metadata)
    values(j.org_id,null,'crm.baserow_job_finished','client',j.client_id,
      jsonb_build_object('jobId',j.id,'meetingId',j.meeting_id,'status',final_status,'method',method,'errorCode',p_error));
  return final_status;
end;
$$;

create or replace function public.begin_crm_baserow_manual(p_client_id uuid,p_kind text,p_expected_revision bigint)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare c public.clients; s public.crm_baserow_sources; l public.crm_client_company_links;
  r public.crm_baserow_manual_requests; profile public.crm_company_profiles;
begin
  if auth.uid() is null or not public.can_manage_client_pipeline(p_client_id) then raise exception 'Client management access required.' using errcode='42501'; end if;
  if p_kind is null or p_kind not in ('search','select','refresh') or p_expected_revision is null or p_expected_revision<0 then raise exception 'Invalid request.' using errcode='22023'; end if;
  select * into c from public.clients where id=p_client_id for update;
  if not public.can_manage_client_pipeline(c.id) then raise exception 'Client access changed.' using errcode='42501'; end if;
  if (select count(*) from public.crm_baserow_sources where org_id=c.org_id and enabled)<>1 then raise exception 'Source configuration unavailable.' using errcode='PT409'; end if;
  select * into s from public.crm_baserow_sources where org_id=c.org_id and enabled for share;
  if c.is_archived or c.id=any(s.protected_client_ids) or (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then
    raise exception 'Client requires owner review.' using errcode='PT409'; end if;
  select * into l from public.crm_client_company_links where client_id=c.id for update;
  if coalesce(l.revision,0)<>p_expected_revision or (l.source_id is not null and l.source_id<>s.id) then raise exception 'Company details changed; reload first.' using errcode='PT409'; end if;
  if p_kind='refresh' and l.company_id is null then raise exception 'Select a company first.' using errcode='PT409'; end if;
  select * into r from public.crm_baserow_manual_requests where client_id=c.id for update;
  if r.token is not null and not r.consumed and r.expires_at>now() then raise exception 'Another company request is running.' using errcode='PT409'; end if;
  if r.requested_at>now()-interval '2 seconds' then raise exception 'Wait briefly before retrying.' using errcode='PT409'; end if;
  if l.company_id is not null then select * into profile from public.crm_company_profiles where id=l.company_id; end if;
  insert into public.crm_baserow_manual_requests(client_id,org_id,actor_id,source_id,token,kind,source_revision,link_revision,company_id,company_revision,source_row_id,expires_at)
    values(c.id,c.org_id,auth.uid(),s.id,gen_random_uuid(),p_kind,s.revision,coalesce(l.revision,0),l.company_id,profile.revision,profile.source_row_id,now()+interval '90 seconds')
    on conflict(client_id) do update set actor_id=excluded.actor_id,source_id=excluded.source_id,token=excluded.token,kind=excluded.kind,
      source_revision=excluded.source_revision,link_revision=excluded.link_revision,company_id=excluded.company_id,
      company_revision=excluded.company_revision,source_row_id=excluded.source_row_id,expires_at=excluded.expires_at,requested_at=now(),consumed=false,verification_input=null returning * into r;
  return jsonb_build_object('token',r.token,'orgId',c.org_id,'revision',r.link_revision,'sourceId',s.id,'sourceRevision',s.revision,
    'companyId',l.company_id,'companyRevision',profile.revision,'rowId',profile.source_row_id,'method',l.match_method,
    'origin',s.instance_origin,'databaseId',s.database_id,'tableId',s.company_table_id,'mappingVersion',s.mapping_version,'schemaHash',s.schema_hash);
end;
$$;

create or replace function public.finish_crm_baserow_manual(p_client_id uuid,p_token uuid,p_import jsonb default null,p_replace boolean default false,p_error text default null)
returns text language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare c public.clients; s public.crm_baserow_sources; l public.crm_client_company_links;
  r public.crm_baserow_manual_requests; profile public.crm_company_profiles; result_revision bigint;
begin
  if p_replace is null or (p_error is not null and p_error !~ '^[a-z0-9_]{1,64}$') then raise exception 'Invalid result.' using errcode='22023'; end if;
  select * into c from public.clients where id=p_client_id for update;
  select * into r from public.crm_baserow_manual_requests where client_id=c.id;
  if r.token is distinct from p_token or r.consumed or r.expires_at<=now() then return 'expired'; end if;
  select * into s from public.crm_baserow_sources where id=r.source_id and org_id=c.org_id for share;
  select * into l from public.crm_client_company_links where client_id=c.id for update;
  if not public.crm_baserow_actor_can_manage(r.actor_id,c.id) then raise exception 'Client access changed.' using errcode='42501'; end if;
  if not s.enabled or s.revision<>r.source_revision or coalesce(l.revision,0)<>r.link_revision or c.is_archived or c.id=any(s.protected_client_ids)
    or (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then return 'stale'; end if;
  if r.company_id is not null and not exists(select 1 from public.crm_company_profiles where id=r.company_id and org_id=c.org_id and revision=r.company_revision) then return 'stale'; end if;
  if p_import is not null then
    if r.kind='search' or not public.crm_baserow_import_valid(p_import) or (p_import->>'mappingVersion')::integer<>s.mapping_version then raise exception 'Invalid mapped result.' using errcode='22023'; end if;
    if r.kind='refresh' and (p_import->>'rowId')::bigint<>r.source_row_id then raise exception 'Refresh cannot replace company.' using errcode='PT409'; end if;
    if r.kind='select' and r.source_row_id is not null and (p_import->>'rowId')::bigint<>r.source_row_id and not p_replace then raise exception 'Confirm company replacement.' using errcode='PT409'; end if;
    perform pg_advisory_xact_lock(hashtextextended('crm-company:'||s.id||':'||(p_import->>'rowId'),0));
    select * into profile from public.crm_company_profiles where org_id=c.org_id and source_id=s.id and source_row_id=(p_import->>'rowId')::bigint for update;
    if coalesce(profile.revision,0)<>(p_import->>'observedRevision')::bigint then return 'stale'; end if;
    if profile.id is null then insert into public.crm_company_profiles(org_id,source_id,source_row_id,imported_company_name)
      values(c.org_id,s.id,(p_import->>'rowId')::bigint,p_import->>'name') returning * into profile; end if;
    update public.crm_company_profiles set imported_company_name=p_import->>'name',imported_company_phone=p_import->>'phone',
      imported_research_email=p_import->>'researchEmail',imported_owner_first_name=p_import->>'ownerFirstName',imported_owner_last_name=p_import->>'ownerLastName',
      imported_city=p_import->>'city',imported_region=p_import->>'region',imported_country=p_import->>'country',imported_website_url=p_import->>'website',
      imported_website_domain=p_import->>'domain',imported_industry=p_import->>'industry',imported_sub_industry=p_import->>'subIndustry',
      imported_prepared_summary=p_import->>'preparedSummary',imported_contacts=p_import->'contacts',imported_outreach=p_import->'outreach',
      imported_activities=p_import->'activities',imported_extra=p_import->'extra',source_content_hash=p_import->>'contentHash',mapping_version=s.mapping_version,
      sync_status='current',sync_attempted_at=now(),last_synced_at=now(),sync_error_code=null where id=profile.id;
    if l.client_id is null then
      insert into public.crm_client_company_links(client_id,org_id,source_id,company_id,match_status,match_method,linked_at)
        values(c.id,c.org_id,s.id,profile.id,'linked','manual',now()) returning revision into result_revision;
    else
      update public.crm_client_company_links set company_id=profile.id,match_status='linked',match_method=case when r.kind='select' then 'manual' else match_method end,
        booking_company_name=case when r.kind='select' then public.crm_baserow_booking_name(c.company_name) else booking_company_name end,
        booking_review_required=case when r.kind='select' then false else booking_review_required end,
        candidate_row_ids='{}',linked_at=case when r.kind='select' then now() else coalesce(linked_at,now()) end where client_id=c.id returning revision into result_revision;
    end if;
  elsif p_error is not null and r.kind='refresh' and r.company_id is not null then
    update public.crm_company_profiles set sync_status=case p_error when 'source_missing' then 'source_missing' when 'schema_changed' then 'schema_changed' else 'failed' end,
      sync_error_code=p_error,sync_attempted_at=now() where id=r.company_id;
  end if;
  update public.crm_baserow_manual_requests set consumed=true where client_id=c.id and token=p_token;
  insert into public.audit_log(org_id,actor_user_id,action,target_type,target_id,metadata)
    values(c.org_id,r.actor_id,'crm.baserow_manual_'||r.kind,'client',c.id,
      jsonb_build_object('status',case when p_error is null then 'completed' else 'failed' end,'rowId',profile.source_row_id,
        'previousRowId',r.source_row_id,'linkRevision',result_revision,'errorCode',p_error,'verification',r.verification_input));
  return case when p_error is null then 'completed' else 'failed' end;
end;
$$;

create or replace function public.read_crm_baserow_company_answers(p_client_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_catalog as $$
declare c public.clients;latest record;
begin
 if not public.can_use_crm_baserow_controls(p_client_id) then raise exception 'Client management access required.' using errcode='42501';end if;
 select * into c from public.clients where id=p_client_id;
 select a.details,i.company_name into latest from public.crm_baserow_booking_answers a join public.meetings m on m.id=a.meeting_id and m.org_id=a.org_id
  left join public.crm_baserow_booking_intents i on i.meeting_id=m.id and i.org_id=m.org_id
  where m.client_id=c.id and m.org_id=c.org_id order by a.event_at desc,a.meeting_id desc limit 1;
 if not found or public.crm_baserow_company_name_key(latest.company_name) is distinct from public.crm_baserow_company_name_key(c.company_name) then return '{}'::jsonb;end if;
 return coalesce(latest.details,'{}'::jsonb)-'companyEmail';
end;
$$;
create or replace function public.begin_crm_baserow_verified_manual(p_client_id uuid,p_kind text,p_expected_revision bigint,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare receipt jsonb;
begin
 if p_input is null or jsonb_typeof(p_input)<>'object' or p_input->>'policyVersion' is distinct from 'company-name-phone-city-v1'
  or coalesce(p_input->>'selectionMode','') not in ('automatic','explicit','refresh')
  or jsonb_typeof(p_input->'companyName') is distinct from 'string' or length(p_input->>'companyName') not between 1 and 300
  or p_input->>'companyName' ~ '[[:cntrl:]]' or not public.crm_baserow_identifiers_valid(p_input-array['companyName','policyVersion','selectionMode']) then
  raise exception 'Invalid company verification input.' using errcode='22023';end if;
 receipt:=public.begin_crm_baserow_manual(p_client_id,p_kind,p_expected_revision);
 update public.crm_baserow_manual_requests set verification_input=p_input where client_id=p_client_id and token=(receipt->>'token')::uuid and actor_id=auth.uid();
 return receipt;
end;
$$;
revoke all on function public.crm_baserow_identifiers_valid(jsonb),public.crm_baserow_policy_input(public.crm_baserow_booking_intents),
 public.read_crm_baserow_company_answers(uuid),public.begin_crm_baserow_verified_manual(uuid,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.read_crm_baserow_company_answers(uuid),public.begin_crm_baserow_verified_manual(uuid,text,bigint,jsonb) to authenticated;
commit;
