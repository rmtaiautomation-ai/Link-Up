-- Module 13 Phase 2: additive storage and narrow manual override boundary only.
-- Apply after 20261029000100_calcom_nonretryable_conflicts.sql when released.
-- No source configuration seed, backfill, provider call, worker or scheduler activation.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

-- Existing IDs are already unique; this index permits tenant-safe composite FKs.
create unique index if not exists clients_crm_identity_org_idx on public.clients(id,org_id);

create table if not exists public.crm_baserow_sources (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  instance_origin text not null check(instance_origin ~ '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$'),
  database_id bigint not null check(database_id>0),
  company_table_id bigint not null check(company_table_id>0),
  mapping_version integer not null default 1 check(mapping_version>0),
  schema_hash text check(schema_hash ~ '^[a-f0-9]{64}$'),
  enabled boolean not null default false,
  starts_at timestamptz,
  protected_client_ids uuid[] not null default '{}' check(cardinality(protected_client_ids)<=200 and array_position(protected_client_ids,null) is null),
  revision bigint not null default 1 check(revision>0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(id,org_id), unique(org_id,instance_origin,company_table_id),
  check(not enabled or starts_at is not null)
);

create table if not exists public.crm_company_profiles (
  id uuid primary key default gen_random_uuid(), org_id uuid not null,
  source_id uuid not null, source_row_id bigint not null check(source_row_id>0),
  imported_company_name text not null check(length(btrim(imported_company_name)) between 1 and 300),
  imported_company_phone text, imported_research_email text,
  imported_owner_first_name text, imported_owner_last_name text,
  imported_city text, imported_region text, imported_country text,
  imported_website_url text, imported_website_domain text, imported_industry text, imported_sub_industry text,
  imported_about_text text, imported_prepared_summary text,
  imported_contacts jsonb not null default '[]' check(jsonb_typeof(imported_contacts)='array' and jsonb_array_length(imported_contacts)<=1000),
  imported_outreach jsonb not null default '[]' check(jsonb_typeof(imported_outreach)='array' and jsonb_array_length(imported_outreach)<=1000),
  imported_activities jsonb not null default '[]' check(jsonb_typeof(imported_activities)='array' and jsonb_array_length(imported_activities)<=1000),
  imported_extra jsonb not null default '{}' check(jsonb_typeof(imported_extra)='object'),
  source_content_hash text check(source_content_hash ~ '^[a-f0-9]{64}$'),
  mapping_version integer not null default 1 check(mapping_version>0),
  sync_status text not null default 'pending' check(sync_status in ('pending','current','failed','source_missing','schema_changed')),
  sync_attempted_at timestamptz, last_synced_at timestamptz,
  sync_error_code text check(sync_error_code ~ '^[a-z0-9_]{1,64}$'),
  profile_summary text, profile_source_url text,
  profile_source_kind text check(profile_source_kind in ('baserow','website')),
  profile_content_hash text check(profile_content_hash ~ '^[a-f0-9]{64}$'),
  profile_generator_version text,
  profile_status text not null default 'pending' check(profile_status in ('pending','current','unavailable','failed')),
  profile_attempted_at timestamptz, profile_retrieved_at timestamptz,
  profile_error_code text check(profile_error_code ~ '^[a-z0-9_]{1,64}$'),
  revision bigint not null default 1 check(revision>0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(source_id,org_id) references public.crm_baserow_sources(id,org_id),
  unique(id,org_id,source_id), unique(org_id,source_id,source_row_id)
);
comment on column public.crm_company_profiles.imported_research_email is
  'Baserow field 8162 is owner-confirmed mixed contact/company email. Not a verified company-email matching key.';
comment on column public.crm_company_profiles.imported_extra is
  'Only reviewed mapped research fields with source IDs. Not a raw provider payload or secret store.';

create or replace function public.crm_company_overrides_valid(p_value jsonb)
returns boolean language plpgsql immutable set search_path=pg_catalog as $$
declare item record;
begin
  if p_value is null or jsonb_typeof(p_value)<>'object' then return false; end if;
  for item in select * from jsonb_each(p_value) loop
    if item.key not in ('company_name','company_phone','company_email','owner_first_name','owner_last_name',
      'city','region','country','website_url','about_text','profile_summary')
      or jsonb_typeof(item.value) not in ('string','null')
      or length(item.value #>> '{}')>(case item.key
        when 'about_text' then 20000 when 'profile_summary' then 20000
        when 'website_url' then 2048 when 'company_email' then 320
        when 'company_phone' then 100 when 'country' then 100 else 300 end) then return false; end if;
  end loop;
  return true;
end;
$$;

create table if not exists public.crm_client_company_links (
  client_id uuid primary key, org_id uuid not null, source_id uuid not null, company_id uuid,
  match_status text not null default 'pending' check(match_status in ('pending','linked','not_matched','review_required','failed')),
  match_method text check(match_method in ('unique_name','company_phone','company_email','manual')),
  match_input_hash text check(match_input_hash ~ '^[a-f0-9]{64}$'),
  candidate_row_ids bigint[] not null default '{}' check(cardinality(candidate_row_ids)<=100 and array_position(candidate_row_ids,null) is null and 0<all(candidate_row_ids)),
  booking_company_name text check(length(booking_company_name)<=300),
  booking_review_required boolean not null default false,
  field_overrides jsonb not null default '{}' check(public.crm_company_overrides_valid(field_overrides)),
  revision bigint not null default 1 check(revision>0),
  linked_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(client_id,org_id) references public.clients(id,org_id),
  foreign key(source_id,org_id) references public.crm_baserow_sources(id,org_id),
  foreign key(company_id,org_id,source_id) references public.crm_company_profiles(id,org_id,source_id),
  check((match_status='linked')=(company_id is not null)),
  check((match_status='linked')=(match_method is not null))
);
-- Draft Module 13 migrations have not been released. Keep reapplication additive
-- too: an older local link without a baseline requires explicit review.
alter table public.crm_client_company_links add column if not exists booking_company_name text check(length(booking_company_name)<=300);
alter table public.crm_client_company_links add column if not exists booking_review_required boolean not null default false;
create index if not exists crm_company_links_company_idx on public.crm_client_company_links(company_id,org_id);

create table if not exists public.crm_baserow_jobs (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, source_id uuid not null,
  client_id uuid not null, company_id uuid, meeting_id uuid references public.meetings(id),
  kind text not null check(kind in ('match','refresh','profile')),
  target_key text generated always as (case when kind='match' then coalesce('meeting:'||meeting_id::text,'client:'||client_id::text)
    else 'company:'||company_id::text end) stored,
  input_hash text not null check(input_hash ~ '^[a-f0-9]{64}$'),
  expected_source_revision bigint not null check(expected_source_revision>0),
  expected_link_revision bigint not null check(expected_link_revision>0),
  expected_company_revision bigint check(expected_company_revision>0),
  status text not null default 'pending' check(status in ('pending','processing','retry','completed','failed','review_required','cancelled')),
  attempts integer not null default 0 check(attempts between 0 and 8),
  next_attempt_at timestamptz not null default now(), lease_id uuid, lease_until timestamptz,
  error_code text check(error_code ~ '^[a-z0-9_]{1,64}$'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(source_id,org_id) references public.crm_baserow_sources(id,org_id),
  foreign key(client_id,org_id) references public.clients(id,org_id),
  foreign key(company_id,org_id,source_id) references public.crm_company_profiles(id,org_id,source_id),
  unique(org_id,source_id,target_key,kind,input_hash),
  check(kind='match' or (company_id is not null and expected_company_revision is not null)),
  check((status='processing')=(lease_id is not null and lease_until is not null)),
  check((lease_id is null)=(lease_until is null))
);
create index if not exists crm_baserow_jobs_due_idx on public.crm_baserow_jobs(status,next_attempt_at)
  where status in ('pending','retry','processing');

-- Security-definer triggers enforce cross-table invariants for trusted writers too.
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
    if (new.id,new.org_id,new.source_id,new.source_row_id,new.created_at) is distinct from (old.id,old.org_id,old.source_id,old.source_row_id,old.created_at) then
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
drop trigger if exists crm_baserow_sources_identity on public.crm_baserow_sources;
create trigger crm_baserow_sources_identity before update on public.crm_baserow_sources
  for each row execute function public.guard_crm_baserow_identity();
drop trigger if exists crm_company_profiles_identity on public.crm_company_profiles;
create trigger crm_company_profiles_identity before update on public.crm_company_profiles
  for each row execute function public.guard_crm_baserow_identity();

create or replace function public.guard_crm_baserow_client_link()
returns trigger language plpgsql security definer set search_path=public,pg_catalog as $$
declare c public.clients; s public.crm_baserow_sources;
begin
  select * into c from public.clients where id=new.client_id and org_id=new.org_id for update;
  if not found then raise exception 'Client scope is unavailable.' using errcode='42501'; end if;
  select * into s from public.crm_baserow_sources where id=new.source_id and org_id=new.org_id;
  if not found then raise exception 'Source scope is unavailable.' using errcode='42501'; end if;
  if c.is_archived or c.id=any(s.protected_client_ids) or
    (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then
    raise exception 'Client is archived, protected or ambiguous; explicit review required.' using errcode='PT409';
  end if;
  if tg_op='INSERT' then
    if not s.enabled then raise exception 'Source is disabled.' using errcode='PT409'; end if;
    -- Existing local values, including an intentional empty string, win on first link.
    if c.company_name is not null then new.field_overrides:=new.field_overrides||jsonb_build_object('company_name',c.company_name); end if;
    if new.company_id is not null and length(btrim(c.company_name)) between 1 and 300 and c.company_name !~ '[[:cntrl:]]' then
      new.booking_company_name:=btrim(c.company_name); end if;
    new.revision:=1;
  else
    if (new.client_id,new.org_id,new.source_id) is distinct from (old.client_id,old.org_id,old.source_id) then
      raise exception 'Client link identity is immutable.' using errcode='PT409'; end if;
    if old.company_id is null and new.company_id is not null and length(btrim(c.company_name)) between 1 and 300 and c.company_name !~ '[[:cntrl:]]' then
      new.booking_company_name:=btrim(c.company_name); end if;
    new.revision:=old.revision+1;
  end if;
  new.updated_at:=statement_timestamp(); return new;
end;
$$;
drop trigger if exists crm_client_company_links_guard on public.crm_client_company_links;
create trigger crm_client_company_links_guard before insert or update on public.crm_client_company_links
  for each row execute function public.guard_crm_baserow_client_link();

create or replace function public.guard_crm_baserow_job()
returns trigger language plpgsql security definer set search_path=public,pg_catalog as $$
declare c public.clients; s public.crm_baserow_sources;
begin
  if tg_op='UPDATE' then
    if (new.id,new.org_id,new.source_id,new.client_id,new.company_id,new.meeting_id,new.kind,new.input_hash,
      new.expected_source_revision,new.expected_link_revision,new.expected_company_revision)
      is distinct from (old.id,old.org_id,old.source_id,old.client_id,old.company_id,old.meeting_id,old.kind,old.input_hash,
      old.expected_source_revision,old.expected_link_revision,old.expected_company_revision) then
      raise exception 'Job identity is immutable.' using errcode='PT409'; end if;
    new.updated_at:=statement_timestamp(); return new;
  end if;
  select * into c from public.clients where id=new.client_id and org_id=new.org_id for key share;
  select * into s from public.crm_baserow_sources where id=new.source_id and org_id=new.org_id;
  if c.id is null or s.id is null then raise exception 'Job scope is unavailable.' using errcode='42501'; end if;
  if not s.enabled or c.is_archived or c.id=any(s.protected_client_ids) or s.revision<>new.expected_source_revision
    or (select count(*) from public.clients where org_id=c.org_id and lower(btrim(email))=lower(btrim(c.email)))>1 then
    raise exception 'Job target requires review or source is disabled/stale.' using errcode='PT409'; end if;
  if new.meeting_id is not null and not exists(select 1 from public.meetings where id=new.meeting_id and org_id=new.org_id and client_id=new.client_id) then
    raise exception 'Meeting belongs to a different client scope.' using errcode='42501'; end if;
  if not exists(select 1 from public.crm_client_company_links where client_id=new.client_id and org_id=new.org_id
    and source_id=new.source_id and revision=new.expected_link_revision
    and (new.kind='match' or company_id=new.company_id)) then
    raise exception 'Job link is stale or points to another company.' using errcode='PT409'; end if;
  if new.company_id is not null and not exists(select 1 from public.crm_company_profiles where id=new.company_id
    and org_id=new.org_id and source_id=new.source_id and revision=new.expected_company_revision) then
    raise exception 'Job company version is stale.' using errcode='PT409'; end if;
  if new.kind='match' and new.meeting_id is not null and exists(select 1 from public.meetings
    where id=new.meeting_id and created_at<s.starts_at) then
    raise exception 'Booking predates source rollout.' using errcode='PT409'; end if;
  return new;
end;
$$;
drop trigger if exists crm_baserow_jobs_guard on public.crm_baserow_jobs;
create trigger crm_baserow_jobs_guard before insert or update on public.crm_baserow_jobs
  for each row execute function public.guard_crm_baserow_job();

alter table public.crm_baserow_sources enable row level security;
alter table public.crm_company_profiles enable row level security;
alter table public.crm_client_company_links enable row level security;
alter table public.crm_baserow_jobs enable row level security;
revoke all on public.crm_baserow_sources,public.crm_company_profiles,public.crm_client_company_links,public.crm_baserow_jobs from public,anon,authenticated,service_role;
grant select,insert,update on public.crm_baserow_sources,public.crm_company_profiles,public.crm_client_company_links,public.crm_baserow_jobs to service_role;
grant select on public.crm_company_profiles,public.crm_client_company_links to authenticated;
drop policy if exists crm_client_company_links_read on public.crm_client_company_links;
create policy crm_client_company_links_read on public.crm_client_company_links for select to authenticated using(public.is_org_member(org_id));
drop policy if exists crm_company_profiles_read on public.crm_company_profiles;
create policy crm_company_profiles_read on public.crm_company_profiles for select to authenticated using(public.is_org_member(org_id)
  and exists(select 1 from public.crm_client_company_links l where l.company_id=crm_company_profiles.id and l.org_id=crm_company_profiles.org_id));

create or replace function public.set_crm_company_override(p_client_id uuid,p_field text,p_value text,p_clear boolean,p_expected_revision bigint)
returns bigint language plpgsql security definer set search_path=public,pg_catalog as $$
declare c public.clients; l public.crm_client_company_links; changed jsonb; result bigint;
begin
  if auth.uid() is null or not public.can_manage_client_pipeline(p_client_id) then
    raise exception 'Client management access required.' using errcode='42501'; end if;
  if p_clear is null or p_expected_revision is null or p_expected_revision<1 or p_field is null
    or p_field not in ('company_name','company_phone','company_email','owner_first_name','owner_last_name','city','region','country','website_url','about_text','profile_summary')
    or not public.crm_company_overrides_valid(jsonb_build_object(p_field,p_value)) then
    raise exception 'Invalid company override.' using errcode='22023'; end if;
  select * into c from public.clients where id=p_client_id for update;
  select * into l from public.crm_client_company_links where client_id=c.id and org_id=c.org_id for update;
  if not found then raise exception 'Client company link is unavailable.' using errcode='P0002'; end if;
  if l.revision<>p_expected_revision then raise exception 'Company details changed; refresh first.' using errcode='PT409'; end if;
  changed:=case when p_clear then l.field_overrides-p_field else l.field_overrides||jsonb_build_object(p_field,p_value) end;
  if changed=l.field_overrides then return l.revision; end if;
  update public.crm_client_company_links set field_overrides=changed where client_id=l.client_id returning revision into result;
  insert into public.audit_log(org_id,actor_user_id,action,target_type,target_id,metadata)
    values(c.org_id,auth.uid(),'crm.company_override_changed','client',c.id,
      jsonb_build_object('field',p_field,'cleared',p_clear,'linkRevision',result));
  return result;
end;
$$;
revoke all on function public.crm_company_overrides_valid(jsonb),public.guard_crm_baserow_identity(),
  public.guard_crm_baserow_client_link(),public.guard_crm_baserow_job(),
  public.set_crm_company_override(uuid,text,text,boolean,bigint) from public,anon,authenticated,service_role;
grant execute on function public.set_crm_company_override(uuid,text,text,boolean,bigint) to authenticated;
-- Trusted imports still pass type/tenant checks. No authenticated direct DML.
grant execute on function public.crm_company_overrides_valid(jsonb) to service_role;
commit;
