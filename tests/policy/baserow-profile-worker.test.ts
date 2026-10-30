import { readFileSync } from "node:fs";
import { beforeAll,beforeEach,afterAll,expect,test,vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createBaserowWorkerTestDb,baserowWorkerSqlTransport } from "./baserow-worker-sql-fixture";
import { buildCompanyProfile,type ProfileInput } from "@/lib/baserow/profile";
import { runCompanyProfileWorker } from "@/lib/baserow/profile-worker";
import { ProfileError } from "@/lib/baserow/profile-web";
import { reviewedBaserowSchemaHash } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
const org="a0000000-0000-4000-8000-000000000001",foreign="a0000000-0000-4000-8000-000000000002",client="b0000000-0000-4000-8000-000000000001",source="c0000000-0000-4000-8000-000000000001",company="e0000000-0000-4000-8000-000000000001",actor="d0000000-0000-4000-8000-000000000001";
const config={orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:"local-profile-only-token"};
const text="Example Company provides plumbing maintenance and repair services for homes and businesses. Our team serves local customers with scheduled maintenance, emergency repairs and installation support.";
let db:PGlite;
const rows=async<T=Record<string,unknown>>(sql:string,args:unknown[]=[])=> (await db.query<T>(sql,args)).rows;
const rpc=(name:string,args:Record<string,unknown>)=>baserowWorkerSqlTransport(db).rpc(name,args);
async function request(){const revision=(await rows<{revision:number}>("select revision::int from crm_client_company_links where client_id=$1",[client]))[0]!.revision;
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await db.exec("set role authenticated");try{
  return await rpc("request_crm_company_profile",{p_client_id:client,p_expected_revision:revision});
}finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}}
const run=(build?:NonNullable<Parameters<typeof runCompanyProfileWorker>[2]>["build"])=>runCompanyProfileWorker(baserowWorkerSqlTransport(db),config,{build,random:()=>0});
const claim=()=>rpc("claim_crm_company_profile",{p_org_id:org,p_source_id:source});
async function finish(j:Record<string,unknown>,profile:unknown,status="current"){return rpc("finish_crm_company_profile",{p_org_id:org,p_job_id:j.id,p_lease_id:j.lease_id,p_status:status,p_result:profile,p_error:null});}
async function age(){await db.exec("update crm_baserow_jobs set created_at=now()-interval '20 seconds'");}
beforeAll(async()=>{
  db=await createBaserowWorkerTestDb();
  await db.exec("create or replace function can_manage_client_pipeline(p_client uuid) returns boolean language sql stable security definer as $$select exists(select 1 from clients c join org_members m on m.org_id=c.org_id where c.id=p_client and m.user_id=auth.uid() and m.status='active' and m.removed_at is null and m.role='administrator')$$;");
  await db.exec(readFileSync("supabase/migrations/20261030000100_baserow_crm_controls.sql","utf8"));
  await db.exec(readFileSync("supabase/migrations/20261030000200_baserow_company_profiles.sql","utf8"));await db.exec(readFileSync("supabase/migrations/20261030000300_baserow_booking_identifiers.sql","utf8"));
});
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
  await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);truncate organizations,profiles,clients,meetings,org_members cascade");
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);await db.query("insert into profiles(id) values($1)",[actor]);await db.query("insert into org_members values($1,$2,'administrator','active',null)",[org,actor]);
  await db.query("insert into clients(id,org_id,name,email,company_name) values($1,$2,'Booker','booker@example.test','Local company')",[client,org]);
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,profiles_enabled,starts_at,schema_hash) values($1,$2,$3,263,847,true,true,now()-interval '1 hour',$4)",[source,org,config.origin,reviewedBaserowSchemaHash()]);
  await db.query("insert into crm_company_profiles(id,org_id,source_id,source_row_id,imported_company_name,imported_prepared_summary,imported_website_url) values($1,$2,$3,54,'Example Company',$4,'https://example.com')",[company,org,source,text]);
  await db.query("insert into crm_client_company_links(client_id,org_id,source_id,company_id,match_status,match_method) values($1,$2,$3,$4,'linked','manual')",[client,org,source,company]);
});
test("prepared Baserow profile is durably queued, published with provenance and audited",async()=>{
  const before=await rows("select * from clients");expect((await request()).error).toBeNull();
  expect(await run()).toEqual({status:"completed",claimed:1,reused:false});expect(await run()).toEqual({status:"idle",claimed:0});
  expect(await rows("select profile_summary,profile_source_kind,profile_excerpt_kind,profile_status from crm_company_profiles")).toEqual([{profile_summary:text,profile_source_kind:"baserow",profile_excerpt_kind:"prepared_summary",profile_status:"current"}]);
  expect(await rows("select * from clients")).toEqual(before);expect(await rows("select actor_user_id,action from audit_log")).toEqual([{actor_user_id:actor,action:"crm.company_profile_finished"}]);
  expect(await rows("select field_overrides from crm_client_company_links")).toEqual([{field_overrides:{company_name:"Local company"}}]);
});
test("unchanged cached source avoids another fetch without extending retention",async()=>{
  await request();await run();const cache=await rows("select created_at,expires_at from crm_company_profile_cache");await age();await request();
  const build=vi.fn();expect(await run(build)).toEqual({status:"completed",claimed:1,reused:true});expect(build).not.toHaveBeenCalled();
  expect(await rows("select created_at,expires_at from crm_company_profile_cache")).toEqual(cache);
});
test("expired cache is deleted and refreshed; changed input invalidates cached text",async()=>{
  await request();await run();await age();await db.exec("update crm_company_profile_cache set expires_at=now()-interval '1 second';update crm_company_profiles set imported_prepared_summary=imported_prepared_summary||' Updated source.'");
  await request();const build=vi.fn(buildCompanyProfile);expect((await run(build)).status).toBe("completed");expect(build).toHaveBeenCalledTimes(1);
  expect((await rows<{profile_summary:string}>("select profile_summary from crm_company_profiles"))[0]!.profile_summary).toContain("Updated source.");
});
test("website fallback stores actual source URLs and source excerpts separately",async()=>{
  await db.exec("update crm_company_profiles set imported_prepared_summary=null");await request();
  const build=(input:ProfileInput)=>buildCompanyProfile(input,async()=>({pages:[{url:"https://example.com/about",text}]}));
  expect((await run(build)).status).toBe("completed");expect(await rows("select profile_source_url,profile_source_urls,profile_excerpt_kind from crm_company_profiles")).toEqual([{profile_source_url:"https://example.com/about",profile_source_urls:["https://example.com/about"],profile_excerpt_kind:"source_excerpt"}]);
});
test("website failure preserves last-good text, provenance and manual profile correction",async()=>{
  await request();await run();await age();await db.exec("update crm_company_profiles set imported_prepared_summary=null;update crm_client_company_links set field_overrides=field_overrides||'{\"profile_summary\":\"Manual correction\"}'");
  const before=await rows("select profile_summary,profile_source_kind,profile_retrieved_at from crm_company_profiles");await request();
  expect((await run(async()=>{throw new ProfileError("website_restricted");})).status).toBe("failed");
  expect(await rows("select profile_summary,profile_source_kind,profile_retrieved_at from crm_company_profiles")).toEqual(before);
  expect(await rows("select profile_status,profile_error_code from crm_company_profiles")).toEqual([{profile_status:"unavailable",profile_error_code:"website_restricted"}]);
});
test("retryable outage uses bounded backoff and can recover",async()=>{
  await request();expect((await run(async()=>{throw new ProfileError("website_timeout");})).status).toBe("retry");
  expect(await run()).toEqual({status:"idle",claimed:0});await db.exec("update crm_baserow_jobs set next_attempt_at=now()-interval '1 second'");expect((await run()).status).toBe("completed");
});
test.each(["source_disable","profiles_disable","archive","protect","duplicate","revoke","override","company_revision"])("%s during generation cancels stale publication",async change=>{
  await request();const build=async(input:ProfileInput)=>{
    if(change==="source_disable")await db.exec("update crm_baserow_sources set enabled=false");if(change==="profiles_disable")await db.exec("update crm_baserow_sources set profiles_enabled=false");
    if(change==="archive")await db.exec("update clients set is_archived=true");if(change==="protect")await db.query("update crm_baserow_sources set protected_client_ids=array[$1::uuid]",[client]);
    if(change==="duplicate")await db.query("insert into clients(org_id,name,email) values($1,'Duplicate',' BOOKER@example.test ')",[org]);
    if(change==="revoke")await db.exec("update org_members set status='suspended'");if(change==="override")await db.exec("update crm_client_company_links set field_overrides=field_overrides||'{\"city\":\"Manual\"}'");
    if(change==="company_revision")await db.exec("update crm_company_profiles set imported_city='Newer import'");return buildCompanyProfile(input);
  };expect((await run(build)).status).toBe("cancelled");expect(await rows("select profile_summary from crm_company_profiles")).toEqual([{profile_summary:null}]);
});
test("expired lease reclaims work and blocks the old owner",async()=>{
  await request();const first=(await claim()).data as Record<string,unknown>;await db.exec("update crm_baserow_jobs set lease_until=now()-interval '1 second'");
  const second=(await claim()).data as Record<string,unknown>;expect(first.lease_id).not.toBe(second.lease_id);
  expect((await finish(first,await buildCompanyProfile({name:"Example",rowId:54,preparedSummary:text,aboutText:null,website:null}))).data).toBe("lease_lost");
});
test("anonymous/foreign callers cannot queue; authenticated callers cannot finish/read extracts",async()=>{
  await db.exec("set role anon");expect((await rpc("request_crm_company_profile",{p_client_id:client,p_expected_revision:1})).error).toHaveProperty("code","42501");await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await db.exec("set role authenticated");try{
    await expect(rows("select * from crm_company_profile_cache")).rejects.toHaveProperty("code","42501");
    expect((await rpc("finish_crm_company_profile",{p_org_id:org,p_job_id:company,p_lease_id:company,p_status:"failed"})).error).toHaveProperty("code","42501");
  }finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}
  await db.exec("update org_members set status='suspended'");expect((await request()).error).toHaveProperty("code","42501");
});
test("automatic booking-linked import queues profile work and booking worker ignores it",async()=>{
  await db.query("insert into meetings(org_id,client_id,booking_uid,meeting_type,status,created_at) values($1,$2,'local-booking','client','scheduled',now())",[org,client]);
  await db.exec("update crm_client_company_links set linked_at=now()");expect(await rows("select kind,requested_by from crm_baserow_jobs")).toEqual([{kind:"profile",requested_by:null}]);
  expect((await rpc("claim_crm_baserow_job",{p_org_id:org,p_source_id:source})).data).toBeNull();expect((await run()).status).toBe("completed");
});
test("reapplying profile migration preserves data and does not patch booking claim twice",async()=>{
  await request();await run();const before=await rows("select profile_summary,profile_retrieved_at from crm_company_profiles");await db.exec(readFileSync("supabase/migrations/20261030000300_baserow_booking_identifiers.sql","utf8"));expect(await rows("select profile_summary,profile_retrieved_at from crm_company_profiles")).toEqual(before);
});
test("bounded reconciliation recovers a committed import with no profile job",async()=>{
  await db.query("insert into meetings(org_id,client_id,booking_uid,meeting_type,status,created_at) values($1,$2,'recover-profile','client','scheduled',now())",[org,client]);
  expect(await rows("select * from crm_baserow_jobs")).toHaveLength(0);expect((await run()).status).toBe("completed");
});
test("attempt limit records failure while keeping the last good profile",async()=>{
  await request();const j=(await claim()).data as Record<string,unknown>;await db.exec("update crm_baserow_jobs set attempts=8,lease_until=now()-interval '1 second'");
  expect(await run()).toEqual({status:"idle",claimed:0});expect(await rows("select profile_status,profile_error_code from crm_company_profiles")).toEqual([{profile_status:"failed",profile_error_code:"attempt_limit"}]);expect((await finish(j,null,"failed")).data).toBe("lease_lost");
});
test("completion audit failure rolls back cached text and profile publication",async()=>{
  await request();await db.exec("create function qa_profile_audit_fail() returns trigger language plpgsql as $$begin raise exception 'fixture';end$$;create trigger qa_profile_audit_fail before insert on audit_log for each row execute function qa_profile_audit_fail()");
  try{await expect(run()).rejects.toThrow("storage is unavailable");expect(await rows("select * from crm_company_profile_cache")).toHaveLength(0);expect(await rows("select profile_summary from crm_company_profiles")).toEqual([{profile_summary:null}]);}
  finally{await db.exec("drop trigger qa_profile_audit_fail on audit_log;drop function qa_profile_audit_fail()");}
});
test("malformed provenance and cache reuse claims are rejected",async()=>{
  await request();const j=(await claim()).data as Record<string,unknown>,profile=await buildCompanyProfile({name:"Example",rowId:54,preparedSummary:text,aboutText:null,website:null});
  expect((await finish(j,{...profile,sourceKind:"website",sourceUrl:"http://localhost/private",sourceUrls:["http://localhost/private"]})).error).toHaveProperty("code","22023");
  expect((await rpc("finish_crm_company_profile",{p_org_id:org,p_job_id:j.id,p_lease_id:j.lease_id,p_status:"current",p_result:profile,p_reused:true})).error).toHaveProperty("code","PT409");
});
test("profile provenance can update independently of a failed research sync",async()=>{
  await db.exec("update crm_company_profiles set sync_status='source_missing',sync_error_code='source_missing'");await request();
  expect((await run()).status).toBe("completed");expect(await rows("select sync_status,profile_status from crm_company_profiles")).toEqual([{sync_status:"source_missing",profile_status:"current"}]);
});
