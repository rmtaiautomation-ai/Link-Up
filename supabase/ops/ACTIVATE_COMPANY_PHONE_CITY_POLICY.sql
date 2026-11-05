-- RELEASE STEP ONLY: after compatible code is deployed and checked.
-- Do not run while preparing Phases 3-5. Does not switch database or schedules.
-- Source revision advances normally; no guard/lease is disabled or bypassed.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $activate$
declare s public.crm_baserow_sources;
begin
 select * into strict s from public.crm_baserow_sources
 where id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid
 and org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid for update;
 if s.instance_origin<>'https://baserow-robotshelper.freeddns.org' or s.database_id<>263 or s.company_table_id<>847
  or not s.enabled or not s.profiles_enabled or s.starts_at is null or s.schema_hash is null
  or cardinality(s.protected_client_ids)<>4 or not s.protected_client_ids @> array[
   'b8ce4ea8-88d2-4d6f-8d32-79897173b6b1'::uuid,'09bcb6e0-dda7-474d-a7d0-f126b4c7f3f1'::uuid,
   '1f6dfb31-34d8-46f1-b8d4-6ef845dbfbee'::uuid,'67091df4-097a-4dff-96cb-7074291ae0a8'::uuid] then
  raise exception 'Reviewed staging source boundary differs; stop and review.' using errcode='22023';end if;
 if s.matching_policy='company-name-phone-city-v1' then return;end if;
 if exists(select 1 from public.crm_baserow_jobs where source_id=s.id and status in ('pending','retry','processing')) then
  raise exception 'Outstanding company work must finish or be reviewed before policy activation. Do not clear leases.' using errcode='PT409';end if;
 update public.crm_baserow_sources set matching_policy='company-name-phone-city-v1' where id=s.id;
end;
$activate$;
commit;
select matching_policy,starts_at,enabled,profiles_enabled from public.crm_baserow_sources
where id='7751bfc4-08b0-4516-b0cd-a72729b77215'::uuid;
