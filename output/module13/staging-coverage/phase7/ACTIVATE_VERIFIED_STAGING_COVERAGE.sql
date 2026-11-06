-- Prepared after isolated Preview and compatible Production scheduled acceptance.
-- Verified code: 7342f207828df11142fa222e46aafa2836acca8f. No credentials are included.
-- Copy this ENTIRE file into one NEW Supabase SQL Editor query and run it.
set app.module13.staging_release = 'staging-v2-verified';

-- PREPARED ONLY. Do not run before the compatible app is deployed and verified.
-- Release operator must explicitly attest the reviewed release in this session:
--   set app.module13.staging_release = 'staging-v2-verified';
-- This attestation is not a substitute for deployment/authorization checks.
-- No Baserow writes, database switch, schedule change or historical rematch.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
do $activation$
declare s public.crm_baserow_sources;
begin
 if current_setting('app.module13.staging_release',true) is distinct from 'staging-v2-verified' then
  raise exception 'Deploy and verify the compatible release before activating staging coverage.' using errcode='22023';
 end if;
 select * into strict s from public.crm_baserow_sources
  where id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid
    and org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid for update;
 if s.instance_origin<>'https://baserow-robotshelper.freeddns.org' or s.database_id<>263 or s.company_table_id<>847
  or not s.enabled or not s.profiles_enabled or s.starts_at is distinct from '2026-10-30T16:26:57.633+00'::timestamptz
  or s.mapping_version<>1 or s.schema_hash is distinct from '9fb1d4c280047b59df9bbc89efebb5885cbdf0ec4b23f21e0f015e0ea760499d' or s.matching_policy<>'company-name-phone-city-v1'
  or not s.protected_client_ids @> array['b8ce4ea8-88d2-4d6f-8d32-79897173b6b1','09bcb6e0-dda7-474d-a7d0-f126b4c7f3f1',
    '1f6dfb31-34d8-46f1-b8d4-6ef845dbfbee','67091df4-097a-4dff-96cb-7074291ae0a8']::uuid[] then
  raise exception 'Unexpected source boundary. Stop and review the configuration.' using errcode='22023';
 end if;
 if s.coverage_version=2 and s.coverage_schema_hash='a8f3494d3dccb604644aedc39c6b513844e9ceee4418702a63d510c591ad9a01' then return;end if;
 if s.coverage_version<>1 or s.coverage_schema_hash is not null then
  raise exception 'Unexpected coverage state; no configuration changed.' using errcode='22023';end if;
 if exists(select 1 from public.crm_baserow_jobs where source_id=s.id and status in ('pending','retry','processing'))
  or exists(select 1 from public.crm_baserow_manual_requests where source_id=s.id and not consumed and expires_at>clock_timestamp()) then
  raise exception 'Company work is unfinished. Wait for it to finish; do not clear or cancel leases.' using errcode='PT409';
 end if;
 update public.crm_baserow_sources set coverage_version=2,
  coverage_schema_hash='a8f3494d3dccb604644aedc39c6b513844e9ceee4418702a63d510c591ad9a01'
 where id=s.id;
end;
$activation$;
commit;
select database_id,company_table_id,matching_policy,coverage_version,coverage_schema_hash,revision,starts_at
from public.crm_baserow_sources where id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid;
