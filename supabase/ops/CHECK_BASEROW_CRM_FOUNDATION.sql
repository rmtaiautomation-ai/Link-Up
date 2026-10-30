-- Read-only verification AFTER the Phase 2 migration is released.
-- Before application, installed=false is expected; do not apply old schema bundles.
-- No source values, credentials, client data or worker dispatch are selected.
with expected(name,member_read) as (values
  ('crm_baserow_sources',false),('crm_company_profiles',true),
  ('crm_client_company_links',true),('crm_baserow_jobs',false)
)
select e.name,c.oid is not null installed,c.relrowsecurity rls_enabled,e.member_read expected_member_read,
  has_table_privilege('anon',c.oid,'select') anon_read,
  has_table_privilege('authenticated',c.oid,'select') member_read,
  has_table_privilege('authenticated',c.oid,'insert,update,delete,truncate') member_any_write,
  has_table_privilege('service_role',c.oid,'select') service_read,
  has_table_privilege('service_role',c.oid,'insert') service_insert,
  has_table_privilege('service_role',c.oid,'update') service_update,
  has_table_privilege('service_role',c.oid,'delete,truncate') service_any_delete
from expected e left join pg_class c on c.oid=to_regclass('public.'||e.name)
order by e.name;

select p.proname,p.prosecdef security_definer,
  has_function_privilege('anon',p.oid,'execute') anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') member_execute
from pg_proc p where p.pronamespace='public'::regnamespace
  and p.proname in ('set_crm_company_override','guard_crm_baserow_identity','guard_crm_baserow_client_link','guard_crm_baserow_job','crm_company_overrides_valid')
order by p.proname;
