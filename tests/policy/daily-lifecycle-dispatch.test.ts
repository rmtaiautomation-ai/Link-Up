import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, afterAll, expect, test } from "vitest";
const migration=readFileSync("supabase/migrations/20261027000100_daily_lifecycle_dispatch.sql","utf8");
const activation=readFileSync("supabase/ops/ACTIVATE_DAILY_LIFECYCLE_SCHEDULER.sql","utf8");
const pause=readFileSync("supabase/ops/PAUSE_DAILY_LIFECYCLE_SCHEDULER.sql","utf8");
const db=new PGlite();
const url="https://robots-helper-two.vercel.app/api/cron/daily-lifecycle",secret="test-only-daily-lifecycle-32-character-secret";
beforeAll(async()=>{
  // Simulate only extension transports; execute the exact application/activation SQL.
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);
    create schema net;
    create table net.http_request_queue(id bigint generated always as identity primary key,url text,headers jsonb,body jsonb,timeout_milliseconds integer);
    create table net._http_response(id bigint primary key,status_code integer,timed_out boolean,content text);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as $$
      insert into net.http_request_queue(url,headers,body,timeout_milliseconds) values($1,$2,$3,$4) returning id $$;
    create schema cron;create table cron.job(jobid bigint generated always as identity primary key,jobname text unique,schedule text,command text,active boolean default true);
    create table cron.job_run_details(jobid bigint,status text,start_time timestamptz,end_time timestamptz);
    create function cron.schedule(text,text,text) returns bigint language sql as $$
      insert into cron.job(jobname,schedule,command) values($1,$2,$3) on conflict(jobname)
      do update set schedule=excluded.schedule,command=excluded.command,active=true returning jobid $$;
    create function cron.alter_job(job_id bigint,active boolean) returns void language sql as $$ update cron.job set active=$2 where jobid=$1 $$;`);
  await db.exec(migration);
});
afterAll(async()=>{await db.close();});
beforeEach(async()=>{
  await db.exec("truncate vault.decrypted_secrets,net.http_request_queue,net._http_response,public.daily_lifecycle_dispatches,cron.job,cron.job_run_details");
  await db.query("insert into vault.decrypted_secrets values('daily_lifecycle_worker_url',$1),('daily_lifecycle_cron_secret',$2)",[url,secret]);
});
async function dispatch(){return (await db.query<{id:number}>("select public.dispatch_daily_lifecycle() id")).rows[0]!.id;}
async function health(){return (await db.query<{result:Array<Record<string,unknown>>}>("select public.read_daily_lifecycle_dispatch_health() result")).rows[0]!.result;}
async function respond(id:number,status:number,content:string,timedOut=false){
  await db.query("delete from net.http_request_queue where id=$1",[id]);
  await db.query("insert into net._http_response values($1,$2,$3,$4)",[id,status,timedOut,content]);
}
test("dispatch uses exact endpoint, protected bearer, empty scope and 60-second timeout; migration alone schedules nothing",async()=>{
  expect((await db.query("select * from cron.job")).rows).toEqual([]);
  const id=await dispatch();
  expect((await db.query("select * from net.http_request_queue where id=$1",[id])).rows[0]).toMatchObject({url,headers:{Authorization:`Bearer ${secret}`},body:{},timeout_milliseconds:60000});
  expect((await health())[0]).toMatchObject({requestId:id,state:"queued",counts:null});
});
test.each([null,"https://other.example/api/cron/daily-lifecycle",url+"?secret=bad"])("invalid destination fails before queuing (%s)",async value=>{
  await db.query("update vault.decrypted_secrets set decrypted_secret=$1 where name='daily_lifecycle_worker_url'",[value]);
  await expect(dispatch()).rejects.toHaveProperty("code","22023");expect((await db.query("select * from net.http_request_queue")).rows).toEqual([]);
});
test.each([null,"short"," ".repeat(35)])("invalid secret cannot dispatch (%s)",async value=>{
  await db.query("update vault.decrypted_secrets set decrypted_secret=$1 where name='daily_lifecycle_cron_secret'",[value]);
  await expect(dispatch()).rejects.toHaveProperty("code","22023");
});
test("missing/duplicate Vault configuration fails safely",async()=>{
  await db.exec("delete from vault.decrypted_secrets where name='daily_lifecycle_cron_secret'");await expect(dispatch()).rejects.toHaveProperty("code","22023");
  await db.query("insert into vault.decrypted_secrets values('daily_lifecycle_cron_secret',$1),('daily_lifecycle_cron_secret',$1)",[secret]);
  await expect(dispatch()).rejects.toHaveProperty("code","22023");
  try{await expect(db.exec(activation)).rejects.toThrow("Configure the Daily lifecycle URL");}
  finally{await db.exec("rollback");}
});
test.each(["anon","authenticated"])("%s cannot dispatch, inspect history or read diagnostics",async role=>{
  await db.exec(`set role ${role}`);
  try{for(const sql of ["select public.dispatch_daily_lifecycle()","select public.read_daily_lifecycle_dispatch_health()","select public.read_daily_lifecycle_schedule_state()","select * from public.daily_lifecycle_dispatches"])
    await expect(db.query(sql)).rejects.toHaveProperty("code","42501");
  }finally{await db.exec("reset role");}
});
test.each([
  [200,'{"checked":3,"retired":2,"pending":0}',false,"completed"],
  [200,'{"checked":3,"retired":1,"pending":1}',false,"retry_pending"],
  [503,'{"error":"private bearer must not appear"}',false,"failed"],
  [401,'{"error":"Unauthorized"}',false,"failed"],
  [200,'{"checked":3,"retired":3,"pending":3}',false,"failed"],
  [200,'{"checked":"private","retired":0,"pending":0}',false,"failed"],
  [200,'not JSON',false,"failed"],
  [200,'{}',true,"timeout"],
] as const)("HTTP outcome %s %s is classified %s",async(status,body,timeout,expected)=>{
  const id=await dispatch();await respond(id,status,body,timeout);
  const result=await health();expect(result[0]).toMatchObject({state:expected,httpStatus:status});
  expect(JSON.stringify(result)).not.toContain("private");expect(JSON.stringify(result)).not.toContain(secret);
});
test("expired HTTP response is unknown, not a successful run; diagnostics bounded at ten",async()=>{
  const id=await dispatch();await db.query("delete from net.http_request_queue where id=$1",[id]);
  expect((await health())[0]).toHaveProperty("state","awaiting_response");
  await db.exec("update public.daily_lifecycle_dispatches set dispatched_at=now()-interval '8 hours'");
  expect((await health())[0]).toHaveProperty("state","response_unavailable");
  for(let i=0;i<12;i++)await dispatch();expect(await health()).toHaveLength(10);
});
test("activation and reapplication touch only this schedule; pause is scoped and retention preserves recent evidence",async()=>{
  expect((await db.query<{state:unknown}>("select public.read_daily_lifecycle_schedule_state() state")).rows[0]!.state).toEqual({configured:false});
  await db.query("insert into cron.job(jobname,schedule,command) values('robots-helper-booking-emails','* * * * *','existing email command')");
  await db.exec(activation);await db.exec(activation);
  expect((await db.query<{state:unknown}>("select public.read_daily_lifecycle_schedule_state() state")).rows[0]!.state).toMatchObject({configured:true,active:true,schedule:"* * * * *",lastRunStatus:null});
  await db.exec("insert into cron.job_run_details select jobid,'succeeded',now(),now() from cron.job where jobname='robots-helper-daily-lifecycle'");
  expect((await db.query<{state:unknown}>("select public.read_daily_lifecycle_schedule_state() state")).rows[0]!.state).toMatchObject({lastRunStatus:"succeeded"});
  expect((await db.query("select * from cron.job where jobname='robots-helper-daily-lifecycle'")).rows).toHaveLength(1);
  expect((await db.query("select command from cron.job where jobname='robots-helper-booking-emails'")).rows[0]).toHaveProperty("command","existing email command");
  await db.exec(pause);expect((await db.query("select active from cron.job where jobname='robots-helper-daily-lifecycle'")).rows[0]).toHaveProperty("active",false);
  await dispatch();await db.exec("update public.daily_lifecycle_dispatches set dispatched_at=now()-interval '8 days'");
  await dispatch();await db.exec(migration);expect((await db.query("select * from public.daily_lifecycle_dispatches")).rows).toHaveLength(1);
});
