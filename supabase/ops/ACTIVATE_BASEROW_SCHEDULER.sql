-- Activate only after production code/env/source and Vault are verified.
-- Does not edit the existing Daily or booking-email schedules.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
begin
  if to_regprocedure('public.dispatch_crm_baserow_workers()') is null then raise exception 'Apply the Module 13 dispatch migration first.'; end if;
  if (select count(*) from vault.decrypted_secrets where name='baserow_worker_origin'
      and decrypted_secret='https://robots-helper-two.vercel.app')<>1
    or (select count(*) from vault.decrypted_secrets where name='baserow_cron_secret'
      and length(decrypted_secret)>=32 and decrypted_secret !~ '[[:space:]]')<>1 then
    raise exception 'Configure the matching company worker origin and secret in Vault first.';
  end if;
  if not exists(select 1 from public.crm_baserow_sources where org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid
      and instance_origin='https://baserow-robotshelper.freeddns.org' and database_id=263 and company_table_id=847
      and enabled and profiles_enabled and starts_at is not null and schema_hash is not null and mapping_version=1) then
    raise exception 'Verify and activate the intended company source first.';
  end if;
end;
$$;
select cron.schedule('robots-helper-baserow','* * * * *','select public.dispatch_crm_baserow_workers();');
commit;
select public.read_crm_baserow_schedule_state();
select public.read_crm_baserow_dispatch_health();
