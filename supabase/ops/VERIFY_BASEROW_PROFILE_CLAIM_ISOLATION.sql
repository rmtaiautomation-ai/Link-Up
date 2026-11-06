-- READ ONLY. Expected: separated=true, service_execute=true, other_execute=false.
select p.proname,
       position('and kind in (''match'',''refresh'')' in pg_get_functiondef(p.oid))>0 as separated,
       has_function_privilege('service_role',p.oid,'execute') as service_execute,
       has_function_privilege('anon',p.oid,'execute') as anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute
from pg_proc p where p.oid='public.claim_crm_baserow_job(uuid,uuid)'::regprocedure;
