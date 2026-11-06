-- Module 13 staging table coverage. Prepared only; NOT applied online.
-- Compatible with the current app while coverage_version=1. No source switch,
-- provider writes, scheduler changes, protected-client writes or historical rematch.
-- Full reviewed function bodies below retain the existing actor/revision/lease guards.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
alter table public.crm_baserow_sources add column coverage_version integer not null default 1 check(coverage_version in (1,2)),
 add column coverage_schema_hash text check(coverage_schema_hash ~ '^[a-f0-9]{64}$');
alter table public.crm_company_profiles add column source_table_id bigint not null default 847 check(source_table_id in (847,841));
alter table public.crm_company_profiles drop constraint crm_company_profiles_org_id_source_id_source_row_id_key;
alter table public.crm_company_profiles add constraint crm_company_profiles_source_ref_key unique(org_id,source_id,source_table_id,source_row_id);
alter table public.crm_baserow_manual_requests add column source_table_id bigint not null default 847 check(source_table_id in (847,841));
alter table public.crm_baserow_jobs add column coverage_version integer not null default 1 check(coverage_version in (1,2));
create or replace function public.crm_baserow_refs_valid(p jsonb) returns boolean language sql immutable set search_path=pg_catalog as $$
 select case when p is null or jsonb_typeof(p)<>'array' then false else jsonb_array_length(p)<=100 and not exists(
 select 1 from jsonb_array_elements(p) r where jsonb_typeof(r)<>'object' or r-array['tableId','rowId']<>'{}'::jsonb or not r?&array['tableId','rowId']
 or jsonb_typeof(r->'tableId') is distinct from 'number' or r->>'tableId' not in ('847','841') or jsonb_typeof(r->'rowId') is distinct from 'number' or r->>'rowId' !~ '^[1-9][0-9]{0,14}$') end
$$;
alter table public.crm_client_company_links add column candidate_refs jsonb not null default '[]'::jsonb check(public.crm_baserow_refs_valid(candidate_refs));
create or replace function public.stamp_crm_baserow_coverage() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin select coverage_version into strict new.coverage_version from public.crm_baserow_sources where id=new.source_id and org_id=new.org_id;return new;end;$$;
create trigger crm_baserow_job_coverage before insert on public.crm_baserow_jobs for each row execute function public.stamp_crm_baserow_coverage();
create or replace function public.read_crm_baserow_company_revision_ref(p_org_id uuid,p_source_id uuid,p_table_id bigint,p_row_id bigint)
returns bigint language sql stable security definer set search_path=pg_catalog as $$
 select coalesce((select revision from public.crm_company_profiles where org_id=p_org_id and source_id=p_source_id and source_table_id=p_table_id and source_row_id=p_row_id),0)
$$;
revoke all on function public.stamp_crm_baserow_coverage(),public.read_crm_baserow_company_revision_ref(uuid,uuid,bigint,bigint) from public,anon,authenticated;
grant execute on function public.read_crm_baserow_company_revision_ref(uuid,uuid,bigint,bigint) to service_role;
revoke all on function public.crm_baserow_refs_valid(jsonb) from public,anon,authenticated;
grant execute on function public.crm_baserow_refs_valid(jsonb) to service_role;

create or replace function public.guard_crm_baserow_identity()
returns trigger language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if tg_table_name='crm_baserow_sources' then
    if (new.id,new.org_id,new.instance_origin,new.database_id,new.company_table_id,new.created_at)
      is distinct from (old.id,old.org_id,old.instance_origin,old.database_id,old.company_table_id,old.created_at)
      or new.mapping_version<old.mapping_version
      or (new.schema_hash is distinct from old.schema_hash and new.mapping_version<=old.mapping_version) then
      raise exception 'Source identity is immutable; review a new binding.' using errcode='PT409';
    end if;
  else
    if (new.id,new.org_id,new.source_id,new.source_table_id,new.source_row_id,new.created_at) is distinct from (old.id,old.org_id,old.source_id,old.source_table_id,old.source_row_id,old.created_at) then
      raise exception 'Company source identity is immutable.' using errcode='PT409';
    end if;
    if new.sync_status in ('failed','source_missing','schema_changed') and
      (to_jsonb(new)-array['sync_status','sync_error_code','sync_attempted_at','revision','updated_at',
        'profile_summary','profile_source_url','profile_source_kind','profile_content_hash','profile_generator_version',
        'profile_status','profile_attempted_at','profile_retrieved_at','profile_error_code']) is distinct from
      (to_jsonb(old)-array['sync_status','sync_error_code','sync_attempted_at','revision','updated_at',
        'profile_summary','profile_source_url','profile_source_kind','profile_content_hash','profile_generator_version',
        'profile_status','profile_attempted_at','profile_retrieved_at','profile_error_code']) then
      raise exception 'Failed synchronization must preserve the last good import.' using errcode='PT409';
    end if;
    if new.profile_status in ('failed','unavailable') and
      (new.profile_summary,new.profile_source_url,new.profile_source_kind,new.profile_content_hash,new.profile_generator_version,new.profile_retrieved_at)
      is distinct from (old.profile_summary,old.profile_source_url,old.profile_source_kind,old.profile_content_hash,old.profile_generator_version,old.profile_retrieved_at) then
      raise exception 'Failed profile retrieval must preserve the last good profile.' using errcode='PT409';
    end if;
  end if;
  new.revision:=old.revision+1; new.updated_at:=statement_timestamp(); return new;
end;
$$;

create or replace function public.crm_baserow_import_valid(p jsonb)
returns boolean language plpgsql immutable set search_path=public,pg_catalog as $$
declare key text; item jsonb; field record; allowed text[];
begin
  if p is null or jsonb_typeof(p)<>'object' then return false; end if;
  for key in select jsonb_object_keys(p) loop
    if key not in ('tableId','rowId','observedRevision','mappingVersion','contentHash','name','phone','researchEmail','ownerFirstName','ownerLastName',
      'city','region','country','website','domain','industry','subIndustry','preparedSummary','contacts','outreach','activities','extra') then return false; end if;
  end loop;
  if p?'tableId' and (jsonb_typeof(p->'tableId') is distinct from 'number' or p->>'tableId' not in ('847','841')) then return false;end if;
  if coalesce(p->>'tableId','847')<>'847' and (p->'phone'<>'null'::jsonb or p->'city'<>'null'::jsonb or p->'region'<>'null'::jsonb or p->'country'<>'null'::jsonb or p->'ownerFirstName'<>'null'::jsonb or p->'ownerLastName'<>'null'::jsonb or p->'contacts'<>'[]'::jsonb or p->'outreach'<>'[]'::jsonb or p->'activities'<>'[]'::jsonb) then return false;end if;
  if jsonb_typeof(p->'rowId') is distinct from 'number' or (p->>'rowId') !~ '^[1-9][0-9]{0,14}$'
    or jsonb_typeof(p->'observedRevision') is distinct from 'number' or (p->>'observedRevision') !~ '^[0-9]{1,15}$'
    or jsonb_typeof(p->'mappingVersion') is distinct from 'number' or (p->>'mappingVersion') !~ '^[1-9][0-9]{0,8}$'
    or coalesce(p->>'contentHash','') !~ '^[a-f0-9]{64}$'
    or jsonb_typeof(p->'name') is distinct from 'string' or length(btrim(p->>'name')) not between 1 and 300
    or (p->>'name') ~ '[[:cntrl:]]' then return false; end if;
  foreach key in array array['phone','researchEmail','ownerFirstName','ownerLastName','city','region','country','website','domain','industry','subIndustry','preparedSummary'] loop
    if not p?key or jsonb_typeof(p->key) not in ('null','string') or length(p->>key)>(case key when 'preparedSummary' then 20000 when 'website' then 2048 when 'researchEmail' then 320 when 'phone' then 100 when 'country' then 100 else 300 end) then return false; end if;
  end loop;
  foreach key in array array['contacts','outreach','activities'] loop
    if jsonb_typeof(p->key) is distinct from 'array' or jsonb_array_length(p->key)>1000 then return false; end if;
    allowed:=case key when 'contacts' then array['field_8246','field_8249','field_8250','field_8251','field_8252','field_8254','field_8258','field_8324','field_8325']
      when 'outreach' then array['field_8212','field_8213','field_8220','field_8236','field_8241','field_8245','field_8327','field_8329','field_8330','field_8490','field_8492']
      else array['field_8204','field_8202','field_8205','field_8206','field_8207','field_8240'] end;
    for item in select value from jsonb_array_elements(p->key) loop
      if jsonb_typeof(item)<>'object' or (item->>'id') !~ '^[1-9][0-9]{0,14}$'
        or not item ?& array['id','companyRowIds','fields'] or item-array['id','companyRowIds','fields']<>'{}'::jsonb
        or jsonb_typeof(item->'companyRowIds') is distinct from 'array' or not (item->'companyRowIds') @> jsonb_build_array((p->>'rowId')::bigint)
        or jsonb_typeof(item->'fields') is distinct from 'object' then return false; end if;
      if jsonb_array_length(item->'companyRowIds')>1000 or exists(select 1 from jsonb_array_elements_text(item->'companyRowIds') v where v !~ '^[1-9][0-9]{0,14}$')
        or (item->'fields')-allowed<>'{}'::jsonb or not (item->'fields') ?& allowed then return false; end if;
      for field in select * from jsonb_each(item->'fields') loop
        if field.key in ('field_8258','field_8220','field_8236','field_8245','field_8327','field_8207') then
          if jsonb_typeof(field.value)<>'array' or jsonb_array_length(field.value)>1000
            or exists(select 1 from jsonb_array_elements_text(field.value) v where v !~ '^[1-9][0-9]{0,14}$') then return false; end if;
        elsif field.key='field_8324' then
          if jsonb_typeof(field.value)<>'boolean' then return false; end if;
        elsif jsonb_typeof(field.value) not in ('null','string') or length(field.value#>>'{}')>20000 then return false;
        end if;
      end loop;
    end loop;
  end loop;
  if jsonb_typeof(p->'extra') is distinct from 'object' or (p->'extra')-array['researchNotes','personalization','sourceContact','sourceLocationHint','evidence','evidenceTruncated']<>'{}'::jsonb then return false; end if;
  for item in select value from jsonb_each((p->'extra')-array['sourceContact','evidence','evidenceTruncated']) loop
    if jsonb_typeof(item) not in ('null','string') or length(item#>>'{}')>20000 then return false; end if;
  end loop;
  if p->'extra'?'sourceLocationHint' and (jsonb_typeof(p#>'{extra,sourceLocationHint}') not in ('string','null') or length(p#>>'{extra,sourceLocationHint}')>300) then return false;end if;
  if p->'extra'?'sourceContact' then
    item:=p#>'{extra,sourceContact}';
    if jsonb_typeof(item)<>'object' or item-array['firstName','lastName','title','email','phone']<>'{}'::jsonb or not item?&array['firstName','lastName','title','email','phone'] then return false;end if;
    for field in select * from jsonb_each(item) loop
      if jsonb_typeof(field.value) not in ('string','null') or length(field.value#>>'{}')>(case field.key when 'email' then 320 when 'phone' then 100 else 300 end) then return false;end if;
    end loop;
  end if;
  if p->'extra'?'evidenceTruncated' and jsonb_typeof(p#>'{extra,evidenceTruncated}')<>'boolean' then return false;end if;
  if p->'extra'?'evidence' then
    if jsonb_typeof(p#>'{extra,evidence}')<>'array' or jsonb_array_length(p#>'{extra,evidence}')>100 then return false;end if;
    for item in select value from jsonb_array_elements(p#>'{extra,evidence}') loop
      if jsonb_typeof(item)<>'object' or item-array['tableId','rowId','kind','title','summary','status','date','url']<>'{}'::jsonb or not item?&array['tableId','rowId','kind','title','summary','status','date','url'] then return false;end if;
      if jsonb_typeof(item->'tableId') is distinct from 'number' or item->>'tableId' not in ('848','851','854') or jsonb_typeof(item->'rowId') is distinct from 'number' or item->>'rowId' !~ '^[1-9][0-9]{0,14}$' or item->>'kind' is distinct from (case item->>'tableId' when '848' then 'service' when '851' then 'opportunity' when '854' then 'reply' end) then return false;end if;
      foreach key in array array['title','summary','status','date','url'] loop
        if jsonb_typeof(item->key) not in ('string','null') or length(item->>key)>(case key when 'summary' then 1000 when 'date' then 100 when 'url' then 2048 else 300 end) then return false;end if;
      end loop;
    end loop;
  end if;
  return true;
end;
$$;

create or replace function public.read_crm_baserow_company_revision(p_org_id uuid,p_source_id uuid,p_row_id bigint)
returns bigint language sql stable security definer set search_path=public,pg_catalog as $$
  select coalesce((select revision from public.crm_company_profiles where org_id=p_org_id and source_id=p_source_id and source_table_id=847 and source_row_id=p_row_id),0)
$$;

create or replace function public.claim_crm_baserow_job(p_org_id uuid,p_source_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare item record; j public.crm_baserow_jobs;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('crm-baserow-claim:'||p_org_id||':'||p_source_id,0)) then return null; end if;
  for item in select id from public.crm_baserow_jobs where org_id=p_org_id and source_id=p_source_id
    and ((status in ('pending','retry') and next_attempt_at<=now()) or (status='processing' and lease_until<=now()))
    order by next_attempt_at,created_at,id limit 10
  loop
    j:=public.lock_crm_baserow_job(p_org_id,item.id);
    if not ((j.status in ('pending','retry') and j.next_attempt_at<=now()) or (j.status='processing' and j.lease_until<=now())) then continue; end if;
    if not public.crm_baserow_job_current(j) or j.attempts>=8 then
      update public.crm_baserow_jobs set status=case when j.attempts>=8 then 'failed' else 'cancelled' end,
        error_code=case when j.attempts>=8 then 'attempt_limit' else 'stale_state' end,lease_id=null,lease_until=null where id=j.id;
      continue;
    end if;
    update public.crm_baserow_jobs set status='processing',lease_id=gen_random_uuid(),lease_until=now()+interval '90 seconds',
      attempts=attempts+1,error_code=null where id=j.id returning * into j;
    return to_jsonb(j)||jsonb_build_object('stored_match_method',(select match_method from public.crm_client_company_links where client_id=j.client_id),
      'accepted_company_name',(select booking_company_name from public.crm_client_company_links where client_id=j.client_id),
      'contact_company_conflict',public.crm_baserow_job_company_conflict(j),
      'contact_email',(select email from public.clients where id=j.client_id and org_id=j.org_id),'source_table_id',coalesce((select source_table_id from public.crm_company_profiles where id=j.company_id),847),'source_row_id',(select source_row_id from public.crm_company_profiles where id=j.company_id));
  end loop;
  return null;
end;
$$;

create or replace function public.crm_baserow_job_current(j public.crm_baserow_jobs)
returns boolean language sql stable security definer set search_path=public,pg_catalog as $$
  select exists(select 1 from public.crm_baserow_sources s
    join public.clients c on c.id=j.client_id and c.org_id=s.org_id
    join public.crm_client_company_links l on l.client_id=c.id and l.org_id=s.org_id and l.source_id=s.id
    join public.meetings m on m.id=j.meeting_id and m.org_id=s.org_id and m.client_id=c.id
    join public.crm_baserow_booking_intents i on i.meeting_id=m.id and i.org_id=s.org_id and i.client_id=c.id
    where s.id=j.source_id and s.org_id=j.org_id and s.enabled and s.revision=j.expected_source_revision and s.coverage_version=j.coverage_version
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

create or replace function public.guard_crm_baserow_job_input()
returns trigger language plpgsql set search_path=public,pg_catalog as $$
begin
  if (new.input,new.booking_intent_revision,new.coverage_version) is distinct from (old.input,old.booking_intent_revision,old.coverage_version) then
    raise exception 'Enrichment input is immutable.' using errcode='PT409'; end if;
  return new;
end;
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
    if (coalesce((p_result#>>'{import,tableId}')::bigint,847)<>847 and (s.coverage_version<>2 or j.coverage_version<>2)) then raise exception 'Staging coverage is inactive.' using errcode='PT409';end if;
    if coalesce((p_result#>>'{import,tableId}')::bigint,847)<>847 and j.kind='match' then raise exception 'Lead business phone is not verified; select manually.' using errcode='PT409';end if;
    method:=p_result->>'method';
    if method is null or method not in ('unique_name','company_phone','company_email','company_phone_city','manual')
      or (j.kind='match' and method='manual')
      or (j.kind='match' and j.input->>'policyVersion'='company-name-phone-city-v1' and (method not in ('company_phone','company_phone_city') or coalesce(j.input->>'companyPhone','')='' or coalesce(j.input->'identifierIssues','{}'::jsonb)-'companyEmail'<>'{}'::jsonb or (method='company_phone_city' and coalesce(j.input->>'companyCity','')=''))) or (j.kind='refresh' and method is distinct from l.match_method)
      or (p_result#>>'{import,mappingVersion}')::integer<>s.mapping_version then raise exception 'Invalid import method/version.' using errcode='22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('crm-company:'||j.source_id||':'||coalesce((p_result#>>'{import,tableId}')::bigint,847)||':'||(p_result#>>'{import,rowId}'),0));
    select * into profile from public.crm_company_profiles where org_id=j.org_id and source_id=j.source_id
      and source_table_id=coalesce((p_result#>>'{import,tableId}')::bigint,847) and source_row_id=(p_result#>>'{import,rowId}')::bigint for update;
    if coalesce(profile.revision,0)<>(p_result#>>'{import,observedRevision}')::bigint or
      (j.company_id is not null and profile.id is distinct from j.company_id) then
      update public.crm_baserow_jobs set status='cancelled',error_code='company_changed',lease_id=null,lease_until=null where id=j.id;
      return 'cancelled';
    end if;
    if profile.id is null then
      insert into public.crm_company_profiles(org_id,source_id,source_table_id,source_row_id,imported_company_name)
        values(j.org_id,j.source_id,coalesce((p_result#>>'{import,tableId}')::bigint,847),(p_result#>>'{import,rowId}')::bigint,p_result#>>'{import,name}') returning * into profile;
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
      candidate_refs='[]',candidate_row_ids='{}',booking_review_required=false,match_input_hash=j.input_hash,linked_at=coalesce(linked_at,now()) where client_id=j.client_id;
  elsif p_outcome in ('not_matched','review_required') then
    if j.company_id is not null and not (j.kind='refresh' and p_outcome='review_required' and p_error='company_changed') then
      raise exception 'Established source identity cannot be replaced automatically.' using errcode='PT409'; end if;
    if p_result is null or jsonb_typeof(p_result->'candidateIds') is distinct from 'array'
      or jsonb_array_length(p_result->'candidateIds')>100 or p_result-array['candidateIds','candidateRefs']<>'{}'::jsonb
      or exists(select 1 from jsonb_array_elements_text(p_result->'candidateIds') v where v !~ '^[1-9][0-9]{0,14}$') then raise exception 'Invalid candidates.' using errcode='22023'; end if;
    if p_result?'candidateRefs' and (j.coverage_version<>2 or not public.crm_baserow_refs_valid(p_result->'candidateRefs')) then raise exception 'Invalid source references.' using errcode='22023';end if;
    select coalesce(array_agg(value::bigint),'{}') into candidate_ids from jsonb_array_elements_text(p_result->'candidateIds');
    if p_outcome='not_matched' and cardinality(candidate_ids)>0 then raise exception 'Invalid no-match result.' using errcode='22023'; end if;
    if j.company_id is not null then
      -- A contact can book for another company. Keep the established company,
      -- imported history and corrections until an authorized explicit selection.
      update public.crm_client_company_links set booking_review_required=true,candidate_refs=coalesce(p_result->'candidateRefs','[]'::jsonb),candidate_row_ids=candidate_ids,match_input_hash=j.input_hash where client_id=j.client_id;
    else
      update public.crm_client_company_links set match_status=p_outcome,candidate_refs=coalesce(p_result->'candidateRefs','[]'::jsonb),candidate_row_ids=candidate_ids,match_input_hash=j.input_hash where client_id=j.client_id;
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
      jsonb_build_object('jobId',j.id,'meetingId',j.meeting_id,'status',final_status,'method',method,'errorCode',p_error,'tableId',profile.source_table_id,'rowId',profile.source_row_id));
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
  insert into public.crm_baserow_manual_requests(client_id,org_id,actor_id,source_id,token,kind,source_revision,link_revision,company_id,company_revision,source_table_id,source_row_id,expires_at)
    values(c.id,c.org_id,auth.uid(),s.id,gen_random_uuid(),p_kind,s.revision,coalesce(l.revision,0),l.company_id,profile.revision,coalesce(profile.source_table_id,847),profile.source_row_id,now()+interval '90 seconds')
    on conflict(client_id) do update set actor_id=excluded.actor_id,source_id=excluded.source_id,token=excluded.token,kind=excluded.kind,
      source_revision=excluded.source_revision,link_revision=excluded.link_revision,company_id=excluded.company_id,
      company_revision=excluded.company_revision,source_table_id=excluded.source_table_id,source_row_id=excluded.source_row_id,expires_at=excluded.expires_at,requested_at=now(),consumed=false,verification_input=null returning * into r;
  return jsonb_build_object('token',r.token,'orgId',c.org_id,'revision',r.link_revision,'sourceId',s.id,'sourceRevision',s.revision,
    'companyId',l.company_id,'companyRevision',profile.revision,'rowId',profile.source_row_id,'method',l.match_method,
    'coverageVersion',s.coverage_version,'coverageSchemaHash',s.coverage_schema_hash,'rowTableId',coalesce(profile.source_table_id,847),'origin',s.instance_origin,'databaseId',s.database_id,'tableId',s.company_table_id,'mappingVersion',s.mapping_version,'schemaHash',s.schema_hash);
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
    if coalesce((p_import->>'tableId')::bigint,847)<>847 and s.coverage_version<>2 then raise exception 'Staging coverage is inactive.' using errcode='PT409';end if;
    if coalesce((p_import->>'tableId')::bigint,847)<>847 and r.verification_input->>'selectionMode'='automatic' then raise exception 'Lead business phone is not verified; select manually.' using errcode='PT409';end if;
    if r.kind='refresh' and ((p_import->>'rowId')::bigint<>r.source_row_id or coalesce((p_import->>'tableId')::bigint,847)<>r.source_table_id) then raise exception 'Refresh cannot replace company.' using errcode='PT409'; end if;
    if r.kind='select' and r.source_row_id is not null and ((p_import->>'rowId')::bigint<>r.source_row_id or coalesce((p_import->>'tableId')::bigint,847)<>r.source_table_id) and not p_replace then raise exception 'Confirm company replacement.' using errcode='PT409'; end if;
    perform pg_advisory_xact_lock(hashtextextended('crm-company:'||s.id||':'||coalesce((p_import->>'tableId')::bigint,847)||':'||(p_import->>'rowId'),0));
    select * into profile from public.crm_company_profiles where org_id=c.org_id and source_id=s.id and source_table_id=coalesce((p_import->>'tableId')::bigint,847) and source_row_id=(p_import->>'rowId')::bigint for update;
    if coalesce(profile.revision,0)<>(p_import->>'observedRevision')::bigint then return 'stale'; end if;
    if profile.id is null then insert into public.crm_company_profiles(org_id,source_id,source_table_id,source_row_id,imported_company_name)
      values(c.org_id,s.id,coalesce((p_import->>'tableId')::bigint,847),(p_import->>'rowId')::bigint,p_import->>'name') returning * into profile; end if;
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
        candidate_refs='[]',candidate_row_ids='{}',linked_at=case when r.kind='select' then now() else coalesce(linked_at,now()) end where client_id=c.id returning revision into result_revision;
    end if;
  elsif p_error is not null and r.kind='refresh' and r.company_id is not null then
    update public.crm_company_profiles set sync_status=case p_error when 'source_missing' then 'source_missing' when 'schema_changed' then 'schema_changed' else 'failed' end,
      sync_error_code=p_error,sync_attempted_at=now() where id=r.company_id;
  end if;
  update public.crm_baserow_manual_requests set consumed=true where client_id=c.id and token=p_token;
  insert into public.audit_log(org_id,actor_user_id,action,target_type,target_id,metadata)
    values(c.org_id,r.actor_id,'crm.baserow_manual_'||r.kind,'client',c.id,
      jsonb_build_object('status',case when p_error is null then 'completed' else 'failed' end,'rowId',profile.source_row_id,
        'tableId',profile.source_table_id,'previousTableId',r.source_table_id,'previousRowId',r.source_row_id,'linkRevision',result_revision,'errorCode',p_error,'verification',r.verification_input));
  return case when p_error is null then 'completed' else 'failed' end;
end;
$$;

create or replace function public.crm_profile_input_hash(p public.crm_company_profiles)
returns text language sql immutable set search_path=pg_catalog as $$
  select encode(sha256(convert_to((jsonb_build_array('source-summary-v2',p.source_row_id,p.mapping_version,p.imported_prepared_summary,p.imported_about_text,p.imported_website_url)||case when p.source_table_id=847 then '[]'::jsonb else jsonb_build_array(p.source_table_id) end)::text,'UTF8')),'hex')
$$;

create or replace function public.claim_crm_company_profile(p_org_id uuid,p_source_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare item record;j public.crm_baserow_jobs;p public.crm_company_profiles;cached public.crm_company_profile_cache;hash text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('crm-profile-claim:'||p_org_id||':'||p_source_id,0)) then return null;end if;
  delete from public.crm_company_profile_cache where company_id in(select company_id from public.crm_company_profile_cache where org_id=p_org_id and expires_at<=now() limit 10);
  for item in select id from public.crm_baserow_jobs where org_id=p_org_id and source_id=p_source_id and kind='profile'
    and ((status in ('pending','retry') and next_attempt_at<=now()) or (status='processing' and lease_until<=now())) order by next_attempt_at,created_at,id limit 10 loop
    j:=public.lock_crm_baserow_job(p_org_id,item.id);
    if j.status not in ('pending','retry','processing') or (j.status='processing' and j.lease_until>now()) then continue;end if;
    if not public.crm_profile_job_current(j) or j.attempts>=8 then
      if j.attempts>=8 and public.crm_profile_job_current(j) then
        update public.crm_company_profiles set profile_status='failed',profile_attempted_at=now(),profile_error_code='attempt_limit' where id=j.company_id;
      end if;
      update public.crm_baserow_jobs set status=case when j.attempts>=8 then 'failed' else 'cancelled' end,error_code=case when j.attempts>=8 then 'attempt_limit' else 'stale_state' end,lease_id=null,lease_until=null where id=j.id;
      continue;
    end if;
    select * into p from public.crm_company_profiles where id=j.company_id for update;hash:=public.crm_profile_input_hash(p);
    select * into cached from public.crm_company_profile_cache where company_id=p.id and input_hash=hash and expires_at>now();
    update public.crm_baserow_jobs set status='processing',lease_id=gen_random_uuid(),lease_until=now()+interval '90 seconds',attempts=attempts+1,error_code=null where id=j.id returning * into j;
    return to_jsonb(j)||jsonb_build_object('profileInputHash',hash,'profileInput',jsonb_build_object('tableId',p.source_table_id,'name',p.imported_company_name,'rowId',p.source_row_id,
      'preparedSummary',p.imported_prepared_summary,'aboutText',p.imported_about_text,'website',p.imported_website_url),'cached',cached.result);
  end loop;return null;
end;
$$;
notify pgrst, 'reload schema';
commit;
