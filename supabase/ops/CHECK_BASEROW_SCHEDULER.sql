-- Read-only: sanitized job state and actual HTTP outcomes. No Vault values.
select public.read_crm_baserow_schedule_state();
select public.read_crm_baserow_dispatch_health();
select id,org_id,enabled,profiles_enabled,starts_at,mapping_version,
  cardinality(protected_client_ids) as protected_client_count
from public.crm_baserow_sources where org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid;
