-- READ ONLY. Run after 20261106000100; do not activate or change any records.
-- Expected before rollout: coverage_version=1, coverage_schema_hash=NULL,
-- database_id=263, company_table_id=847, original cutoff and policy preserved.
select id, database_id, company_table_id, matching_policy, coverage_version,
       coverage_schema_hash, enabled, profiles_enabled, starts_at, revision
from public.crm_baserow_sources
where id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid
  and org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid;

select table_name,column_name,data_type
from information_schema.columns
where table_schema='public'
  and (table_name,column_name) in
    (('crm_baserow_sources','coverage_version'),('crm_baserow_sources','coverage_schema_hash'),
     ('crm_company_profiles','source_table_id'),('crm_baserow_jobs','coverage_version'),
     ('crm_baserow_manual_requests','source_table_id'),('crm_client_company_links','candidate_refs'))
order by table_name,column_name;

select source_table_id,count(*) as saved_profiles
from public.crm_company_profiles
where source_id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid
group by source_table_id order by source_table_id;

select p.proname,
       has_function_privilege('anon',p.oid,'execute') as anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
       has_function_privilege('service_role',p.oid,'execute') as service_execute
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
  ('read_crm_baserow_company_revision_ref','stamp_crm_baserow_coverage','crm_baserow_refs_valid')
order by p.proname;

select count(*) as protected_clients_present,
       count(*) filter(where is_archived) as protected_clients_archived
from public.clients
where org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid
  and id=any(array['b8ce4ea8-88d2-4d6f-8d32-79897173b6b1','09bcb6e0-dda7-474d-a7d0-f126b4c7f3f1',
    '1f6dfb31-34d8-46f1-b8d4-6ef845dbfbee','67091df4-097a-4dff-96cb-7074291ae0a8']::uuid[]);
-- Presence alone does not establish full history preservation. Compare the
-- separately saved full-row fingerprints before/after controlled acceptance.
