-- Module 13 Phase 4. Apply with the compatible release, after the foundation.
-- No source seed, backfill, HTTP call or scheduler activation.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table if not exists public.crm_baserow_booking_intents (
  meeting_id uuid primary key references public.meetings(id), org_id uuid not null,
  client_id uuid not null, company_name text,
  revision bigint not null default 1 check(revision>0),
  job_id uuid references public.crm_baserow_jobs(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(client_id,org_id) references public.clients(id,org_id),
  check(company_name is null or length(company_name)<=300)
);
alter table public.crm_baserow_booking_intents add column if not exists issue_code text check(issue_code in ('invalid_company'));
alter table public.crm_baserow_booking_intents enable row level security;
revoke all on public.crm_baserow_booking_intents from public,anon,authenticated,service_role;
grant select,insert,update on public.crm_baserow_booking_intents to service_role;
alter table public.crm_baserow_jobs add column if not exists booking_intent_revision bigint;
alter table public.crm_baserow_jobs add column if not exists input jsonb not null default '{}';
create index if not exists meetings_crm_baserow_recovery_idx on public.meetings(org_id,created_at,id)
  where meeting_type='client' and booking_uid is not null;

create or replace function public.crm_baserow_booking_name(p_value text)
returns text language sql immutable set search_path=pg_catalog as $$
  select case when length(p_value)<=300 and length(btrim(p_value)) between 1 and 300 and p_value !~ '[[:cntrl:]]' then btrim(p_value) else null end
$$;

-- Only the actual reviewed Company answer is available today. No attendee email
-- or attendee phone is substituted for a company disambiguator.
create or replace function public.crm_baserow_company_name_key(p_value text)
returns text language sql immutable set search_path=pg_catalog as $$
  select regexp_replace(btrim(translate(translate(lower(normalize(coalesce(p_value,''),NFC)), '.,', ''), '‘’', '''''')), '[[:space:]]+', ' ', 'g')
$$;

create or replace function public.capture_crm_baserow_booking_intent(p_org_id uuid,p_meeting_id uuid,p_booking_change boolean default false)
returns boolean language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare m public.meetings; c public.clients;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found or m.meeting_type<>'client' or m.client_id is null or m.booking_uid is null
    or m.status not in ('scheduled','waiting','in_progress') or m.ended_at is not null or m.company_sync_pending then return false; end if;
  if not exists(select 1 from public.crm_baserow_sources s where s.org_id=m.org_id and s.enabled and m.created_at>=s.starts_at) then return false; end if;
  select * into c from public.clients where id=m.client_id and org_id=m.org_id for update;
  if not found or c.is_archived or exists(select 1 from public.crm_baserow_sources s where s.org_id=m.org_id and s.enabled and c.id=any(s.protected_client_ids))
    or (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then return false; end if;
  insert into public.crm_baserow_booking_intents(meeting_id,org_id,client_id,company_name,issue_code)
    values(m.id,m.org_id,c.id,public.crm_baserow_booking_name(c.company_name),
      case when length(c.company_name)>300 or c.company_name ~ '[[:cntrl:]]' then 'invalid_company' else null end)
    on conflict(meeting_id) do update set company_name=excluded.company_name,revision=crm_baserow_booking_intents.revision+1,
      issue_code=excluded.issue_code,job_id=null,updated_at=statement_timestamp()
    where crm_baserow_booking_intents.org_id=excluded.org_id and crm_baserow_booking_intents.client_id=excluded.client_id
      -- A recovery scan must not replace an earlier meeting's Company answer
      -- with another booking's value from the shared contact row.
      and (p_booking_change or (select count(*) from public.crm_baserow_booking_intents saved where saved.client_id=c.id)<=1)
      and (crm_baserow_booking_intents.company_name is distinct from excluded.company_name
        or crm_baserow_booking_intents.issue_code is distinct from excluded.issue_code);
  return true;
end;
$$;

create or replace function public.capture_crm_baserow_booking_trigger()
returns trigger language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  -- Deferred until the existing atomic company synchronization has finished.
  -- Any optional integration failure rolls back this subtransaction alone.
  begin
    perform public.capture_crm_baserow_booking_intent(new.org_id,new.id,
      tg_op='INSERT' or new.calcom_last_event_at is distinct from old.calcom_last_event_at
        or new.company_sync_pending is distinct from old.company_sync_pending);
  exception when others then null;
  end;
  return null;
end;
$$;
drop trigger if exists meetings_crm_baserow_intent on public.meetings;
create constraint trigger meetings_crm_baserow_intent after insert or update on public.meetings
  deferrable initially deferred for each row execute function public.capture_crm_baserow_booking_trigger();

create or replace function public.guard_crm_baserow_job_input()
returns trigger language plpgsql set search_path=public,pg_catalog as $$
begin
  if (new.input,new.booking_intent_revision) is distinct from (old.input,old.booking_intent_revision) then
    raise exception 'Enrichment input is immutable.' using errcode='PT409'; end if;
  return new;
end;
$$;
drop trigger if exists crm_baserow_job_input_guard on public.crm_baserow_jobs;
create trigger crm_baserow_job_input_guard before update on public.crm_baserow_jobs
  for each row execute function public.guard_crm_baserow_job_input();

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
  fingerprint:=encode(sha256(convert_to(jsonb_build_array('booking-v1',m.id,i.revision,i.company_name,s.revision,s.mapping_version,l.revision,company_revision,
    case when j.status='cancelled' then j.id else null end)::text,'UTF8')),'hex');
  insert into public.crm_baserow_jobs(org_id,source_id,client_id,company_id,meeting_id,kind,input_hash,
    expected_source_revision,expected_link_revision,expected_company_revision,booking_intent_revision,input)
    values(c.org_id,s.id,c.id,l.company_id,m.id,work_kind,fingerprint,s.revision,l.revision,company_revision,i.revision,
      jsonb_build_object('companyName',i.company_name)) on conflict(org_id,source_id,target_key,kind,input_hash) do nothing;
  select * into j from public.crm_baserow_jobs where org_id=p_org_id and source_id=s.id and input_hash=fingerprint
    and meeting_id=m.id and kind=work_kind;
  update public.crm_baserow_booking_intents set job_id=j.id where meeting_id=m.id;
  return j.id;
end;
$$;

create or replace function public.reconcile_crm_baserow_jobs(p_org_id uuid,p_source_id uuid,p_limit integer default 5)
returns integer language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare item record; n integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 5 then raise exception 'Invalid reconciliation limit.' using errcode='22023'; end if;
  for item in select m.id from public.meetings m join public.crm_baserow_sources s on s.org_id=m.org_id and s.id=p_source_id
    join public.clients c on c.id=m.client_id and c.org_id=m.org_id
    left join public.crm_client_company_links l on l.client_id=c.id
    left join public.crm_baserow_booking_intents i on i.meeting_id=m.id
    left join public.crm_baserow_jobs j on j.id=i.job_id
    where m.org_id=p_org_id and s.enabled and m.created_at>=s.starts_at and m.meeting_type='client' and m.client_id is not null
      and m.booking_uid is not null and m.status in ('scheduled','waiting','in_progress') and m.ended_at is null and not m.company_sync_pending
      and not c.is_archived and not c.id=any(s.protected_client_ids) and (l.source_id is null or l.source_id=s.id)
      and (select count(*) from public.clients x where x.org_id=c.org_id and lower(btrim(x.email))=lower(btrim(c.email)))<=1
      and (i.issue_code is null or public.crm_baserow_booking_name(c.company_name) is not null)
      and (j.id is null or j.expected_source_revision<>s.revision or j.status='cancelled')
    order by coalesce(i.updated_at,m.created_at),m.id limit p_limit for update of m skip locked
  loop
    begin
      if public.prepare_crm_baserow_booking_work(p_org_id,item.id,p_source_id) is not null then n:=n+1; end if;
    exception when lock_not_available then null;
    end;
  end loop;
  return n;
end;
$$;

-- All publishing paths lock meeting -> client -> source -> link -> job. The
-- same parent client lock is used by manual corrections and booking ingestion.
create or replace function public.lock_crm_baserow_job(p_org_id uuid,p_job_id uuid)
returns public.crm_baserow_jobs language plpgsql security definer set search_path=public,pg_catalog as $$
declare j public.crm_baserow_jobs;
begin
  select * into j from public.crm_baserow_jobs where id=p_job_id and org_id=p_org_id;
  if j.id is null then return j; end if;
  perform 1 from public.meetings where id=j.meeting_id and org_id=p_org_id for update;
  perform 1 from public.clients where id=j.client_id and org_id=p_org_id for update;
  perform 1 from public.crm_baserow_sources where id=j.source_id and org_id=p_org_id for share;
  perform 1 from public.crm_client_company_links where client_id=j.client_id and org_id=p_org_id for update;
  select * into j from public.crm_baserow_jobs where id=p_job_id and org_id=p_org_id for update;
  return j;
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
      and j.input=jsonb_build_object('companyName',i.company_name)
      and (j.company_id is null or (l.company_id=j.company_id and exists(select 1 from public.crm_company_profiles p
        where p.id=j.company_id and p.org_id=s.org_id and p.source_id=s.id and p.revision=j.expected_company_revision))))
$$;

create or replace function public.crm_baserow_job_company_conflict(j public.crm_baserow_jobs)
returns boolean language sql stable security definer set search_path=public,pg_catalog as $$
  select exists(select 1 from public.crm_client_company_links l where l.client_id=j.client_id and l.org_id=j.org_id and l.source_id=j.source_id and
    case when j.company_id is null then exists(select 1 from public.crm_baserow_booking_intents saved
      where saved.org_id=j.org_id and saved.client_id=j.client_id and saved.meeting_id<>j.meeting_id
        and public.crm_baserow_company_name_key(saved.company_name)<>public.crm_baserow_company_name_key(j.input->>'companyName'))
    else l.booking_company_name is null
      or public.crm_baserow_company_name_key(j.input->>'companyName')<>public.crm_baserow_company_name_key(l.booking_company_name)
      or exists(select 1 from public.crm_baserow_booking_intents saved where saved.org_id=j.org_id and saved.client_id=j.client_id
        and saved.created_at>l.linked_at and public.crm_baserow_company_name_key(saved.company_name)<>public.crm_baserow_company_name_key(l.booking_company_name)) end)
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
      'source_row_id',(select source_row_id from public.crm_company_profiles where id=j.company_id));
  end loop;
  return null;
end;
$$;

create or replace function public.read_crm_baserow_worker_source(p_org_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_catalog as $$
begin
  if (select count(*) from public.crm_baserow_sources where org_id=p_org_id and enabled)>1 then
    raise exception 'Review ambiguous source configuration.' using errcode='PT409'; end if;
  return (select to_jsonb(s) from public.crm_baserow_sources s where org_id=p_org_id and enabled limit 1);
end;
$$;

create or replace function public.read_crm_baserow_company_revision(p_org_id uuid,p_source_id uuid,p_row_id bigint)
returns bigint language sql stable security definer set search_path=public,pg_catalog as $$
  select coalesce((select revision from public.crm_company_profiles where org_id=p_org_id and source_id=p_source_id and source_row_id=p_row_id),0)
$$;

-- Typed import allowlist. Unknown keys, excessive values or unvalidated research
-- collections cannot publish even through this service-only completion boundary.
create or replace function public.crm_baserow_import_valid(p jsonb)
returns boolean language plpgsql immutable set search_path=public,pg_catalog as $$
declare key text; item jsonb; field record; allowed text[];
begin
  if p is null or jsonb_typeof(p)<>'object' then return false; end if;
  for key in select jsonb_object_keys(p) loop
    if key not in ('rowId','observedRevision','mappingVersion','contentHash','name','phone','researchEmail','ownerFirstName','ownerLastName',
      'city','region','country','website','domain','industry','subIndustry','preparedSummary','contacts','outreach','activities','extra') then return false; end if;
  end loop;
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
  if jsonb_typeof(p->'extra') is distinct from 'object' or (p->'extra')-array['researchNotes','personalization']<>'{}'::jsonb then return false; end if;
  for item in select value from jsonb_each(p->'extra') loop
    if jsonb_typeof(item) not in ('null','string') or length(item#>>'{}')>20000 then return false; end if;
  end loop;
  return true;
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
    method:=p_result->>'method';
    if method is null or method not in ('unique_name','company_phone','company_email','manual')
      or (j.kind='match' and method='manual') or (j.kind='refresh' and method is distinct from l.match_method)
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

revoke all on function public.capture_crm_baserow_booking_intent(uuid,uuid,boolean),public.capture_crm_baserow_booking_trigger(),public.crm_baserow_company_name_key(text),
  public.crm_baserow_booking_name(text),
  public.guard_crm_baserow_job_input(),public.prepare_crm_baserow_booking_work(uuid,uuid,uuid),
  public.reconcile_crm_baserow_jobs(uuid,uuid,integer),public.lock_crm_baserow_job(uuid,uuid),
  public.crm_baserow_job_current(public.crm_baserow_jobs),public.claim_crm_baserow_job(uuid,uuid),
  public.crm_baserow_job_company_conflict(public.crm_baserow_jobs),
  public.read_crm_baserow_worker_source(uuid),
  public.read_crm_baserow_company_revision(uuid,uuid,bigint),public.crm_baserow_import_valid(jsonb),
  public.finish_crm_baserow_job(uuid,uuid,uuid,text,jsonb,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.reconcile_crm_baserow_jobs(uuid,uuid,integer),public.claim_crm_baserow_job(uuid,uuid),
  public.read_crm_baserow_worker_source(uuid),
  public.read_crm_baserow_company_revision(uuid,uuid,bigint),
  public.finish_crm_baserow_job(uuid,uuid,uuid,text,jsonb,text,integer) to service_role;
commit;
