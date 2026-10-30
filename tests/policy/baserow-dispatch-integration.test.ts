import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createBaserowWorkerTestDb, baserowWorkerSqlTransport } from "./baserow-worker-sql-fixture";
import { BaserowError, reviewedBaserowSchemaHash } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
const calls=vi.hoisted(()=>({snapshot:vi.fn(),row:vi.fn(),related:vi.fn()}));
vi.mock("@/lib/baserow/client",async()=>({...await vi.importActual<typeof import("@/lib/baserow/client")>("@/lib/baserow/client"),
  BaserowClient:class{companySnapshot=calls.snapshot;companyById=calls.row;relatedRows=calls.related;}}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>baserowWorkerSqlTransport(db)}));
import { POST as enrich } from "@/app/api/cron/baserow-enrichment/route";
import { POST as profiles } from "@/app/api/cron/baserow-profiles/route";
const org="a0000000-0000-4000-8000-000000000001",source="b0000000-0000-4000-8000-000000000001";
const secret="isolated-scheduler-route-secret-".repeat(2);
const summary="Example Company provides plumbing installation and maintenance services for homes and businesses. The team supports local customers with scheduled repairs and equipment service throughout the area.";
let db:PGlite;
const request=(path:string,auth=true)=>new Request(`http://localhost/api/cron/${path}`,{method:"POST",headers:auth?{authorization:`Bearer ${secret}`}:{}});
beforeAll(async()=>{db=await createBaserowWorkerTestDb();await db.exec(readFileSync("supabase/migrations/20261030000100_baserow_crm_controls.sql","utf8"));await db.exec(readFileSync("supabase/migrations/20261030000200_baserow_company_profiles.sql","utf8"));await db.exec(readFileSync("supabase/migrations/20261030000300_baserow_booking_identifiers.sql","utf8"));});
afterAll(async()=>{await db?.close();});afterEach(()=>{vi.unstubAllEnvs();vi.useRealTimers();});
beforeEach(async()=>{
  vi.clearAllMocks();await db.exec("truncate organizations,clients,meetings cascade");await db.query("insert into organizations(id) values($1)",[org]);
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,schema_hash,enabled,profiles_enabled,starts_at) values($1,$2,$3,263,847,$4,true,true,now()-interval '1 hour')",[source,org,REVIEWED_BASEROW_ORIGIN,reviewedBaserowSchemaHash()]);
  await db.query("select create_calcom_booking($1,'isolated-timer-booking','booker@example.test','Booker','Example Company',now(),'Timer fixture',now()+interval '1 day',now()+interval '25 hours','UTC','Retain notes',null,'isolated-room')",[org]);
  for(const [key,value] of Object.entries({BASEROW_CRON_SECRET:secret,BASEROW_WORKER_ENABLED:"true",BASEROW_PROFILES_ENABLED:"true",BASEROW_ORG_ID:org,BASEROW_API_BASE_URL:REVIEWED_BASEROW_ORIGIN,BASEROW_DATABASE_ID:"263",BASEROW_TABLE_ID:"847",BASEROW_API_TOKEN:"isolated-dispatch-source-token"}))vi.stubEnv(key,value);
  calls.snapshot.mockResolvedValue({scope:{orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,mappingVersion:1},observedAt:Date.now(),expiresAt:Date.now()+59000,complete:true,sourceCount:1,companyEmailSourceAvailable:false,
    candidates:[{id:54,name:"Example Company",phones:[],companyEmails:[],country:"US",archived:false}]});
  calls.row.mockResolvedValue({id:54,name:"Example Company",phone:null,researchEmail:null,ownerFirstName:null,ownerLastName:null,city:null,region:null,country:"US",website:null,domain:null,industry:null,subIndustry:null,
    preparedSummary:summary,researchNotes:null,personalization:null,archived:false,contactIds:[],outreachIds:[],activityIds:[]});calls.related.mockResolvedValue([]);
});
test("local timer → protected route → actual worker/SQL recovers delayed work on later ticks",async()=>{
  // This is an in-process timer/Request harness, not Supabase pg_cron or a
  // deployed HTTP observation. Only the external Baserow transport is replaced.
  vi.useFakeTimers({toFake:["setTimeout","clearTimeout"]});
  calls.snapshot.mockRejectedValueOnce(new BaserowError("rate_limit",120));
  const outcomes:Array<{http:number;enrichment:unknown;profile:unknown}>=[];
  const tick=()=>new Promise<void>((resolve,reject)=>setTimeout(()=>{void(async()=>{
    const r=await enrich(request("baserow-enrichment")),p=await profiles(request("baserow-profiles"));outcomes.push({http:r.status,enrichment:await r.json(),profile:await p.json()});resolve();
  })().catch(reject);},1000));
  const first=tick();await vi.advanceTimersByTimeAsync(1000);await first;
  expect(outcomes[0]).toMatchObject({http:200,enrichment:{status:"retry",claimed:1},profile:{status:"idle",claimed:0}});
  const second=tick();await vi.advanceTimersByTimeAsync(1000);await second;expect(outcomes[1]?.enrichment).toEqual({status:"idle",claimed:0});
  await db.exec("update crm_baserow_jobs set next_attempt_at=now()-interval '1 second'");
  const third=tick();await vi.advanceTimersByTimeAsync(1000);await third;
  expect(outcomes[2]).toMatchObject({http:200,enrichment:{status:"completed",claimed:1},profile:{status:"completed",claimed:1}});
  expect((await db.query("select profile_summary,profile_status from crm_company_profiles")).rows).toEqual([{profile_summary:summary,profile_status:"current"}]);
  const publicResult=JSON.stringify(outcomes);for(const forbidden of [secret,"isolated-dispatch-source-token",summary,"booker@example.test"])expect(publicResult).not.toContain(forbidden);
});
test("unauthorized and disabled route dispatches leave the persisted work untouched",async()=>{
  const before=(await db.query("select * from crm_baserow_booking_intents")).rows;
  expect((await enrich(request("baserow-enrichment",false))).status).toBe(401);expect((await profiles(request("baserow-profiles",false))).status).toBe(401);
  vi.stubEnv("BASEROW_WORKER_ENABLED","false");vi.stubEnv("BASEROW_PROFILES_ENABLED","false");
  expect(await(await enrich(request("baserow-enrichment"))).json()).toEqual({status:"disabled"});expect(await(await profiles(request("baserow-profiles"))).json()).toEqual({status:"disabled"});
  expect(calls.snapshot).not.toHaveBeenCalled();expect(calls.row).not.toHaveBeenCalled();expect((await db.query("select * from crm_baserow_jobs")).rows).toHaveLength(0);
  expect((await db.query("select * from crm_baserow_booking_intents")).rows).toEqual(before);
});
