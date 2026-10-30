-- Read-only release verification AFTER the Module 13 controls migration.
-- Does not activate the feature or show request tokens/research/credentials.
select p.proname,p.prosecdef as security_definer,
  has_function_privilege('anon',p.oid,'execute') as anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
  has_function_privilege('service_role',p.oid,'execute') as service_execute
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (
  'can_use_crm_baserow_controls','crm_baserow_actor_can_manage','begin_crm_baserow_manual','finish_crm_baserow_manual') order by p.proname;
select c.relrowsecurity,
  has_table_privilege('anon',c.oid,'select') as anon_read,
  has_table_privilege('authenticated',c.oid,'select') as authenticated_read,
  has_table_privilege('service_role',c.oid,'select') as service_read
from pg_class c where c.oid='public.crm_baserow_manual_requests'::regclass;
select action,count(*) as events,max(created_at) as last_at from public.audit_log
where action like 'crm.baserow_manual_%' or action='crm.company_override_changed' group by action order by action;
