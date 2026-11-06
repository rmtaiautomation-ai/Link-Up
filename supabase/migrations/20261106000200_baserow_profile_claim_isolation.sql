-- Restore booking/profile claim separation after the staging coverage update.
-- Function-body correction only. No source activation, job rewrite or schedule change.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $repair$
declare definition text; anchor text:='and ((status in';
begin
  select pg_get_functiondef('public.claim_crm_baserow_job(uuid,uuid)'::regprocedure) into strict definition;
  if position('and kind in (''match'',''refresh'')' in definition)=0 then
    if (select count(*) from regexp_matches(definition,'and \(\(status in','g'))<>1 then
      raise exception 'Unexpected booking claim function. Stop and review; no change applied.' using errcode='22023';
    end if;
    -- CREATE OR REPLACE keeps the current signature, ownership and privileges.
    execute replace(definition,anchor,'and kind in (''match'',''refresh'') and ((status in');
  end if;
  select pg_get_functiondef('public.claim_crm_baserow_job(uuid,uuid)'::regprocedure) into strict definition;
  if position('and kind in (''match'',''refresh'')' in definition)=0 then
    raise exception 'Booking/profile separation was not installed.' using errcode='22023';
  end if;
end;
$repair$;
commit;

-- Safe receipt: no function bodies, booking payloads or credentials.
select position('and kind in (''match'',''refresh'')' in
         pg_get_functiondef('public.claim_crm_baserow_job(uuid,uuid)'::regprocedure))>0
         as booking_worker_excludes_profile_jobs;
