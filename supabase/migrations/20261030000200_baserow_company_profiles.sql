-- Phase 6: durable source-supported profiles. No provider/scheduler activation.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
alter table public.crm_baserow_sources add column if not exists profiles_enabled boolean not null default false;
alter table public.crm_baserow_jobs add column if not exists requested_by uuid references public.profiles(id);
alter table public.crm_company_profiles add column if not exists profile_source_urls jsonb not null default '[]' check(jsonb_typeof(profile_source_urls)='array' and jsonb_array_length(profile_source_urls)<=3);
alter table public.crm_company_profiles add column if not exists profile_excerpt_kind text check(profile_excerpt_kind in ('prepared_summary','source_excerpt'));
create table if not exists public.crm_company_profile_cache (
  company_id uuid primary key,org_id uuid not null,source_id uuid not null,
  input_hash text not null check(input_hash ~ '^[a-f0-9]{64}$'),
  result jsonb not null check(jsonb_typeof(result)='object' and octet_length(result::text)<=60000),
  expires_at timestamptz not null,created_at timestamptz not null default now(),
  foreign key(company_id,org_id,source_id) references public.crm_company_profiles(id,org_id,source_id)
);
alter table public.crm_company_profile_cache enable row level security;
revoke all on public.crm_company_profile_cache from public,anon,authenticated,service_role;
create or replace function public.guard_crm_profile_extra()
returns trigger language plpgsql set search_path=public,pg_catalog as $$
begin
  if tg_table_name='crm_baserow_jobs' then
    if new.requested_by is distinct from old.requested_by then raise exception 'Profile actor is immutable.' using errcode='PT409'; end if;
  elsif new.profile_status in ('failed','unavailable') and (new.profile_source_urls,new.profile_excerpt_kind) is distinct from (old.profile_source_urls,old.profile_excerpt_kind) then
    raise exception 'Keep the last good profile provenance.' using errcode='PT409';
  end if;return new;
end;
$$;
drop trigger if exists crm_profile_extra_guard on public.crm_company_profiles;
create trigger crm_profile_extra_guard before update on public.crm_company_profiles for each row execute function public.guard_crm_profile_extra();
drop trigger if exists crm_profile_actor_guard on public.crm_baserow_jobs;
create trigger crm_profile_actor_guard before update on public.crm_baserow_jobs for each row execute function public.guard_crm_profile_extra();

-- Provenance belongs to profile state, not imported research. Extend the prior
-- failed-sync preservation comparison for these two additive profile columns.
do $patch$
declare definition text;pattern text:='''profile_status'',''profile_attempted_at'',''profile_retrieved_at'',''profile_error_code''';
begin
  select pg_get_functiondef('public.guard_crm_baserow_identity()'::regprocedure) into definition;
  if position('profile_source_urls' in definition)=0 then
    if position(pattern in definition)=0 then raise exception 'Review profile/import preservation guard.';end if;
    execute replace(definition,pattern,pattern||',''profile_source_urls'',''profile_excerpt_kind''');
  end if;
end;
$patch$;

create or replace function public.crm_profile_input_hash(p public.crm_company_profiles)
returns text language sql immutable set search_path=pg_catalog as $$
  select encode(sha256(convert_to(jsonb_build_array('source-excerpt-v1',p.source_row_id,p.mapping_version,p.imported_prepared_summary,p.imported_about_text,p.imported_website_url)::text,'UTF8')),'hex')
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
    values(c.org_id,s.id,c.id,p.id,m.id,'profile',fingerprint,s.revision,l.revision,p.revision,jsonb_build_object('profileVersion','source-excerpt-v1'),p_actor) returning id into new_id;
  return new_id;
end;
$$;
create or replace function public.request_crm_company_profile(p_client_id uuid,p_expected_revision bigint)
returns uuid language plpgsql security definer set search_path=public,pg_catalog as $$
declare result uuid;
begin
  if auth.uid() is null or not public.can_manage_client_pipeline(p_client_id) then raise exception 'Client access required.' using errcode='42501';end if;
  perform 1 from public.clients where id=p_client_id for update;
  if not exists(select 1 from public.crm_client_company_links where client_id=p_client_id and revision=p_expected_revision) then raise exception 'Company changed; reload first.' using errcode='PT409';end if;
  result:=public.queue_crm_company_profile(p_client_id,auth.uid());
  if result is null then raise exception 'Profile source is unavailable.' using errcode='PT409';end if;
  return result;
end;
$$;
create or replace function public.queue_crm_profile_after_import()
returns trigger language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if new.company_id is not null and (tg_op='INSERT' or new.company_id is distinct from old.company_id
    or new.linked_at is distinct from old.linked_at or new.match_input_hash is distinct from old.match_input_hash) then
    begin perform public.queue_crm_company_profile(new.client_id,null);exception when others then null;end;
  end if;return null;
end;
$$;
drop trigger if exists crm_profile_after_import on public.crm_client_company_links;
create constraint trigger crm_profile_after_import after insert or update on public.crm_client_company_links
  deferrable initially deferred for each row execute function public.queue_crm_profile_after_import();

create or replace function public.crm_profile_job_current(j public.crm_baserow_jobs)
returns boolean language sql volatile security definer set search_path=public,pg_catalog as $$
  select j.kind='profile' and exists(select 1 from public.clients c join public.crm_client_company_links l on l.client_id=c.id and l.org_id=c.org_id
    join public.crm_baserow_sources s on s.id=l.source_id and s.org_id=c.org_id
    join public.crm_company_profiles p on p.id=l.company_id and p.org_id=c.org_id and p.source_id=s.id
    where c.id=j.client_id and c.org_id=j.org_id and s.id=j.source_id and p.id=j.company_id
      and s.enabled and s.profiles_enabled and not l.booking_review_required and s.revision=j.expected_source_revision and l.revision=j.expected_link_revision and p.revision=j.expected_company_revision
      and not c.is_archived and not c.id=any(s.protected_client_ids)
      and (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))<=1
      and ((j.requested_by is not null and public.crm_baserow_actor_can_manage(j.requested_by,c.id)) or
        (j.requested_by is null and exists(select 1 from public.meetings m where m.id=j.meeting_id and m.org_id=c.org_id and m.client_id=c.id
          and m.created_at>=s.starts_at and m.status in ('scheduled','waiting','in_progress') and m.ended_at is null))))
$$;

-- Profile jobs have their own claim/completion semantics. Keep the existing
-- booking worker from treating them as stale booking-match work.
do $patch$
declare definition text;
begin
  select pg_get_functiondef('public.claim_crm_baserow_job(uuid,uuid)'::regprocedure) into definition;
  if position('and kind in (''match'',''refresh'')' in definition)=0 then
    if position('and ((status in' in definition)=0 then raise exception 'Review booking claim definition.';end if;
    execute replace(definition,'and ((status in','and kind in (''match'',''refresh'') and ((status in');
  end if;
end;
$patch$;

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
    return to_jsonb(j)||jsonb_build_object('profileInputHash',hash,'profileInput',jsonb_build_object('name',p.imported_company_name,'rowId',p.source_row_id,
      'preparedSummary',p.imported_prepared_summary,'aboutText',p.imported_about_text,'website',p.imported_website_url),'cached',cached.result);
  end loop;return null;
end;
$$;

create or replace function public.reconcile_crm_company_profiles(p_org_id uuid,p_source_id uuid)
returns integer language plpgsql security definer set search_path=public,pg_catalog set lock_timeout='1s' as $$
declare item record;n integer:=0;
begin
  for item in select c.id from public.clients c join public.crm_client_company_links l on l.client_id=c.id and l.org_id=c.org_id
    join public.crm_company_profiles p on p.id=l.company_id and p.org_id=c.org_id
    join public.crm_baserow_sources s on s.id=l.source_id and s.org_id=c.org_id
    where c.org_id=p_org_id and s.id=p_source_id and s.enabled and s.profiles_enabled and not l.booking_review_required and p.profile_status='pending'
      and not c.is_archived and not c.id=any(s.protected_client_ids)
      and (select count(*) from public.clients x where x.org_id=c.org_id and lower(btrim(x.email))=lower(btrim(c.email)))<=1
      and exists(select 1 from public.meetings m where m.org_id=c.org_id and m.client_id=c.id and m.meeting_type='client'
        and m.booking_uid is not null and m.created_at>=s.starts_at and m.status in ('scheduled','waiting','in_progress') and m.ended_at is null)
      and not exists(select 1 from public.crm_baserow_jobs j where j.company_id=p.id and j.kind='profile' and j.status in ('pending','processing','retry')
        and j.expected_source_revision=s.revision and j.expected_company_revision=p.revision)
    order by p.updated_at,c.id limit 5 for update of c skip locked
  loop
    begin if public.queue_crm_company_profile(item.id,null) is not null then n:=n+1;end if;exception when lock_not_available then null;end;
  end loop;return n;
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
      or coalesce(p_result->>'generatorVersion','')<>'source-excerpt-v1' or coalesce(p_result->>'contentHash','') !~ '^[a-f0-9]{64}$'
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
    jsonb_build_object('jobId',j.id,'status',final_status,'errorCode',p_error,'sourceKind',p_result->>'sourceKind','generatorVersion','source-excerpt-v1'));
  return final_status;
end;
$$;
revoke all on function public.guard_crm_profile_extra(),public.crm_profile_input_hash(public.crm_company_profiles),public.queue_crm_company_profile(uuid,uuid),
  public.request_crm_company_profile(uuid,bigint),public.queue_crm_profile_after_import(),public.crm_profile_job_current(public.crm_baserow_jobs),
  public.claim_crm_company_profile(uuid,uuid),public.finish_crm_company_profile(uuid,uuid,uuid,text,jsonb,text,integer,boolean) from public,anon,authenticated,service_role;
revoke all on function public.reconcile_crm_company_profiles(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.request_crm_company_profile(uuid,bigint) to authenticated;
grant execute on function public.claim_crm_company_profile(uuid,uuid),public.finish_crm_company_profile(uuid,uuid,uuid,text,jsonb,text,integer,boolean) to service_role;
grant execute on function public.reconcile_crm_company_profiles(uuid,uuid) to service_role;
commit;
