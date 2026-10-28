-- Stop deterministic Cal.com business conflicts from entering PostgREST 14's
-- automatic SQLSTATE 40001 retry loop. No business rows, grants or signatures
-- change. PT409 preserves conflict semantics without a serialization retry.
-- Release the compatible webhook mapping first. Existing looping backends need
-- separate, exact-PID recovery after confirmation in Postgres logs.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $patch$
declare
  signature text;
  target regprocedure;
  definition text;
  conflict_count integer;
  expected_count integer;
  pattern constant text := $pattern$\merrcode\s*=\s*'40001'$pattern$;
begin
  foreach signature in array array[
    'public.sync_calcom_booking_company(uuid,text,text,timestamp with time zone)',
    'public.apply_calcom_booking_change(uuid,text,text,text,timestamp with time zone,timestamp with time zone,text,timestamp with time zone,text)',
    'public.create_calcom_booking(uuid,text,text,text,text,timestamp with time zone,text,timestamp with time zone,timestamp with time zone,text,text,uuid,text)'
  ] loop
    target := to_regprocedure(signature);
    if target is null then
      raise exception 'Required Cal.com function is missing: %', signature;
    end if;
    definition := pg_get_functiondef(target);
    expected_count := case when signature like '%apply_calcom_booking_change(%' then 4 else 1 end;
    select count(*) into conflict_count from regexp_matches(definition, pattern, 'gi');
    if conflict_count = 0 then
      if (select count(*) from regexp_matches(definition, $pattern$\merrcode\s*=\s*'PT409'$pattern$, 'gi')) <> expected_count then
        raise exception 'Unexpected Cal.com conflict implementation: %', signature;
      end if;
      continue; -- Already applied; no definition rewrite on a second run.
    end if;
    if conflict_count <> expected_count then
      raise exception 'Cal.com conflict definition changed; review before applying: %', signature;
    end if;
    -- pg_get_functiondef preserves all current parameters, owner-independent
    -- security attributes, search_path/timezone settings and function body.
    -- CREATE OR REPLACE retains ownership and existing ACLs.
    execute regexp_replace(definition, pattern, $replacement$errcode='PT409'$replacement$, 'gi');
  end loop;
end;
$patch$;

commit;
