-- Read-only verification AFTER the compatible Module 13 drafts are deployed.
-- Do not run against the current pre-Module-13 schema. No activation, raw SQL,
-- request tokens, credentials, attendee/company text or cache extracts are shown.
select p.oid::regprocedure as function_signature,p.prosecdef as security_definer,
  has_function_privilege('anon',p.oid,'execute') as anon_execute,
  has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
  has_function_privilege('service_role',p.oid,'execute') as service_execute,
  (select count(*) from regexp_matches(p.prosrc,$r$\merrcode\s*=\s*'40001'$r$,'gi')) as manual_serialization_errors
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (
  'crm_baserow_company_name_key','crm_baserow_job_company_conflict',
  'capture_crm_baserow_booking_intent','claim_crm_baserow_job','finish_crm_baserow_job',
  'begin_crm_baserow_manual','finish_crm_baserow_manual',
  'request_crm_company_profile','claim_crm_company_profile','finish_crm_company_profile')
order by p.proname,p.pronargs;

select match_status,booking_review_required,count(*) as links
from public.crm_client_company_links group by match_status,booking_review_required
order by match_status,booking_review_required;

select kind,status,error_code,count(*) as jobs,
  count(*) filter(where status='processing' and lease_until<=clock_timestamp()) as expired_leases,
  min(next_attempt_at) filter(where status in ('pending','retry')) as earliest_next_attempt
from public.crm_baserow_jobs group by kind,status,error_code order by kind,status,error_code;
