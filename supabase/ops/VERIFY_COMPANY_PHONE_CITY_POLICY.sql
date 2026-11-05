-- SELECT only. Run after the new migration. Does not enable a policy or schedule.
select id,database_id,company_table_id,enabled,profiles_enabled,matching_policy,
       starts_at,mapping_version,revision,cardinality(protected_client_ids) as protected_count
from public.crm_baserow_sources
where id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid
  and org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid;

select table_name,column_name,data_type from information_schema.columns
where table_schema='public' and (
 (table_name='crm_baserow_booking_intents' and column_name in ('company_city','company_region','company_country','identifier_issues'))
 or (table_name='crm_baserow_sources' and column_name='matching_policy')
 or (table_name='crm_baserow_manual_requests' and column_name='verification_input'))
order by table_name,column_name;

select p.proname,has_function_privilege('anon',p.oid,'execute') as anon_execute,
 has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,
 has_function_privilege('service_role',p.oid,'execute') as service_execute
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
 ('read_crm_baserow_company_answers','begin_crm_baserow_verified_manual','crm_baserow_policy_input','crm_baserow_identifiers_valid')
order by p.proname;
