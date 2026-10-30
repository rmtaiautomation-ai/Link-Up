-- Module 13 Phase 5: authorized manual research controls. No activation/seed.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create table if not exists public.crm_baserow_manual_requests (
  client_id uuid primary key references public.clients(id), org_id uuid not null,
  actor_id uuid not null references public.profiles(id), source_id uuid not null references public.crm_baserow_sources(id),
  token uuid not null, kind text not null check(kind in ('search','select','refresh')),
  source_revision bigint not null, link_revision bigint not null,
  company_id uuid, company_revision bigint, source_row_id bigint,
  expires_at timestamptz not null, requested_at timestamptz not null default now(),
  consumed boolean not null default false
);
alter table public.crm_baserow_manual_requests enable row level security;
revoke all on public.crm_baserow_manual_requests from public,anon,authenticated,service_role;

create or replace function public.can_use_crm_baserow_controls(p_client_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_catalog as $$
  select auth.uid() is not null and public.can_manage_client_pipeline(p_client_id) and exists(
    select 1 from public.clients c join public.crm_baserow_sources s on s.org_id=c.org_id and s.enabled
    where c.id=p_client_id and not c.is_archived and not c.id=any(s.protected_client_ids)
      and (select count(*) from public.crm_baserow_sources where org_id=c.org_id and enabled)=1
      and (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))<=1)
$$;

-- Evaluate the existing permission function as the original actor again at
-- publication, not an actor supplied by the browser/service completion payload.
create or replace function public.crm_baserow_actor_can_manage(p_actor uuid,p_client uuid)
returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
declare old_sub text:=current_setting('request.jwt.claim.sub',true); old_claims text:=current_setting('request.jwt.claims',true); permitted boolean;
begin
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p_actor)::text,true);
  permitted:=public.can_manage_client_pipeline(p_client);
  perform set_config('request.jwt.claim.sub',coalesce(old_sub,''),true);
  perform set_config('request.jwt.claims',coalesce(old_claims,''),true);
  return coalesce(permitted,false);
exception when others then
  perform set_config('request.jwt.claim.sub',coalesce(old_sub,''),true);
  perform set_config('request.jwt.claims',coalesce(old_claims,''),true);
  raise;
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
      company_revision=excluded.company_revision,source_row_id=excluded.source_row_id,expires_at=excluded.expires_at,requested_at=now(),consumed=false returning * into r;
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
        'previousRowId',r.source_row_id,'linkRevision',result_revision,'errorCode',p_error));
  return case when p_error is null then 'completed' else 'failed' end;
end;
$$;
revoke all on function public.crm_baserow_actor_can_manage(uuid,uuid),public.begin_crm_baserow_manual(uuid,text,bigint),
  public.can_use_crm_baserow_controls(uuid),
  public.finish_crm_baserow_manual(uuid,uuid,jsonb,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.begin_crm_baserow_manual(uuid,text,bigint) to authenticated;
grant execute on function public.can_use_crm_baserow_controls(uuid) to authenticated;
grant execute on function public.finish_crm_baserow_manual(uuid,uuid,jsonb,boolean,text) to service_role;
commit;
