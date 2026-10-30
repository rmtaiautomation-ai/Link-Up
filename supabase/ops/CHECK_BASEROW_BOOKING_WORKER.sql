-- Read-only release checks AFTER both Module 13 migrations are applied.
-- Not an activation script. No source values, booking inputs or secrets selected.
select t.tgname,t.tgdeferrable,t.tginitdeferred,t.tgenabled
from pg_trigger t where t.tgrelid='public.meetings'::regclass and t.tgname='meetings_crm_baserow_intent';

select p.proname,p.prosecdef as security_definer,
  has_function_privilege('anon',p.oid,'execute') as anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
  has_function_privilege('service_role',p.oid,'execute') as service_execute
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (
  'read_crm_baserow_worker_source','reconcile_crm_baserow_jobs','claim_crm_baserow_job',
  'read_crm_baserow_company_revision','finish_crm_baserow_job','lock_crm_baserow_job',
  'capture_crm_baserow_booking_intent','crm_baserow_import_valid') order by p.proname;

select c.relrowsecurity,
  has_table_privilege('anon',c.oid,'select') as anon_read,
  has_table_privilege('authenticated',c.oid,'select') as authenticated_read,
  has_table_privilege('service_role',c.oid,'delete') as service_delete
from pg_class c where c.oid='public.crm_baserow_booking_intents'::regclass;

select status,count(*) as jobs,min(next_attempt_at) as earliest_attempt,
  count(*) filter(where status='processing' and lease_until<now()) as expired_leases
from public.crm_baserow_jobs group by status order by status;
