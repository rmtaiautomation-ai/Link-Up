-- Read-only AFTER the Phase 6 migration, during the compatible release.
-- No private extracts, request tokens, credential values or prospect data.
select p.proname,p.prosecdef,
  has_function_privilege('anon',p.oid,'execute') as anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
  has_function_privilege('service_role',p.oid,'execute') as service_execute
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (
  'request_crm_company_profile','queue_crm_company_profile','claim_crm_company_profile','finish_crm_company_profile','reconcile_crm_company_profiles') order by p.proname;
select c.relrowsecurity,
  has_table_privilege('anon',c.oid,'select') as anon_read,
  has_table_privilege('authenticated',c.oid,'select') as authenticated_read,
  has_table_privilege('service_role',c.oid,'select') as service_direct_read
from pg_class c where c.oid='public.crm_company_profile_cache'::regclass;
select status,count(*) as jobs,count(*) filter(where status='processing' and lease_until<now()) as expired_leases
from public.crm_baserow_jobs where kind='profile' group by status order by status;
select count(*) as cached_profiles,count(*) filter(where expires_at<=now()) as expired_for_cleanup from public.crm_company_profile_cache;
