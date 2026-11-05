import {readFileSync} from "node:fs";
import {afterAll,beforeAll,beforeEach,expect,test} from "vitest";
import type {PGlite} from "@electric-sql/pglite";
import {createBaserowWorkerTestDb} from "./baserow-worker-sql-fixture";
import {reviewedBaserowSchemaHash} from "@/lib/baserow/client";
import {matchBaserowCompany,type CompanySnapshot} from "@/lib/baserow/matching";

// These production-shaped IDs exist only in an ephemeral local database.
const org="8ec2d578-6aa6-4b2f-8525-d8fa80703d6d",source="7751bfc4-08b0-4516-b0cd-a72729b77215";
const protectedIds=["b8ce4ea8-88d2-4d6f-8d32-79897173b6b1","09bcb6e0-dda7-474d-a7d0-f126b4c7f3f1","1f6dfb31-34d8-46f1-b8d4-6ef845dbfbee","67091df4-097a-4dff-96cb-7074291ae0a8"];
const activate=readFileSync("supabase/ops/ACTIVATE_COMPANY_PHONE_CITY_POLICY.sql","utf8");
const migration=readFileSync("supabase/migrations/20261105000100_baserow_company_phone_city_policy.sql","utf8");
let db:PGlite;
const rows=async(sql:string,args:unknown[]=[])=> (await db.query<Record<string,unknown>>(sql,args)).rows;
beforeAll(async()=>{
 db=await createBaserowWorkerTestDb();
 for(const file of ["20261030000100_baserow_crm_controls.sql","20261030000200_baserow_company_profiles.sql","20261030000300_baserow_booking_identifiers.sql"])
  await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
 await db.exec(migration);
});
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
 await db.exec("reset role;truncate organizations cascade");
 await db.query("insert into organizations(id) values($1)",[org]);
 await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,profiles_enabled,starts_at,schema_hash,protected_client_ids) values($1,$2,'https://baserow-robotshelper.freeddns.org',263,847,true,true,'2026-10-30T16:26:57.633Z',$3,$4::uuid[])",[source,org,reviewedBaserowSchemaHash(),protectedIds]);
});

test("schema installation keeps legacy policy; exact activation only advances policy and ordinary revision",async()=>{
 const before=(await rows("select * from crm_baserow_sources"))[0]!;
 expect(before.matching_policy).toBe("legacy-name-phone-email-v1");
 await db.exec(activate);
 const after=(await rows("select * from crm_baserow_sources"))[0]!;
 expect(after.matching_policy).toBe("company-name-phone-city-v1");
 expect(Number(after.revision)).toBe(Number(before.revision)+1);
 const stable=(r:Record<string,unknown>)=>Object.fromEntries(Object.entries(r).filter(([k])=>!["matching_policy","revision","updated_at"].includes(k)));
 expect(stable(after)).toEqual(stable(before));
 await db.exec(activate);
 expect(await rows("select * from crm_baserow_sources")).toEqual([after]);
});

test.each(["database_id=264","company_table_id=848","enabled=false","profiles_enabled=false","enabled=false,starts_at=null","schema_hash=null","protected_client_ids='{}'::uuid[]"])("activation rejects an unexpected source boundary (%s)",async change=>{
 if(["database_id=264","company_table_id=848","schema_hash=null"].includes(change)){
  // The existing identity trigger already prevents editing these fields. Seed
  // a separate wrong binding in this empty fixture to test the operator guard.
  await expect(db.exec("update crm_baserow_sources set "+change)).rejects.toHaveProperty("code","PT409");
  await db.exec("delete from crm_baserow_sources");
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,profiles_enabled,starts_at,schema_hash,protected_client_ids) values($1,$2,'https://baserow-robotshelper.freeddns.org',$3,$4,true,true,'2026-10-30T16:26:57.633Z',$5,$6::uuid[])",[source,org,change.startsWith('database')?264:263,change.startsWith('company')?848:847,change.startsWith('schema')?null:reviewedBaserowSchemaHash(),protectedIds]);
 }else await db.exec("update crm_baserow_sources set "+change);
 const before=await rows("select * from crm_baserow_sources");
 try{await expect(db.exec(activate)).rejects.toHaveProperty("code","22023");}finally{await db.exec("rollback");}
 expect(await rows("select * from crm_baserow_sources")).toEqual(before);
});

test("outstanding work guard blocks activation without cancelling or clearing any lease",async()=>{
 // Isolate only the operator script's queue-drain check. The full booking/job
 // constraints and lease publication have separate real-SQL integration tests.
 await db.exec("alter table crm_baserow_jobs rename to fixture_real_jobs;create table crm_baserow_jobs(source_id uuid,status text,lease_id uuid,lease_until timestamptz)");
 try{
  for(const status of ["pending","retry","processing"]){
   await db.query("insert into crm_baserow_jobs values($1,$2,'00000000-0000-4000-8000-000000000001',now()+interval '1 minute')",[source,status]);
   const before=await rows("select * from crm_baserow_jobs");
   try{await expect(db.exec(activate)).rejects.toHaveProperty("code","PT409");}finally{await db.exec("rollback");}
   expect(await rows("select * from crm_baserow_jobs")).toEqual(before);
   expect((await rows("select matching_policy from crm_baserow_sources"))[0]?.matching_policy).toBe("legacy-name-phone-email-v1");
   await db.exec("truncate crm_baserow_jobs");
  }
 }finally{await db.exec("drop table crm_baserow_jobs;alter table fixture_real_jobs rename to crm_baserow_jobs");}
});

test("new helper permissions match the reviewed narrow authenticated and private boundaries",async()=>{
 for(const name of ["crm_baserow_identifiers_valid","crm_baserow_policy_input","begin_crm_baserow_verified_manual","read_crm_baserow_company_answers"]){
  const result=await rows("select has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') auth,has_function_privilege('service_role',oid,'execute') service from pg_proc where pronamespace='public'::regnamespace and proname=$1",[name]);
  expect(result).toEqual([{anon:false,auth:["begin_crm_baserow_verified_manual","read_crm_baserow_company_answers"].includes(name),service:false}]);
 }
});

const scope={orgId:"fixture",origin:"https://fixture.example",databaseId:263,tableId:847,mappingVersion:1};
const snapshot=():CompanySnapshot=>({scope,observedAt:1000,expiresAt:61000,complete:true,sourceCount:1,companyEmailSourceAvailable:false,candidates:[{id:101,name:"Example LLC",phones:["+12025550123"],country:"US",city:"Austin",region:"TX",archived:false,companyEmails:[]}]});
test.each(["stale","incomplete","foreign"])("strict policy retains the %s snapshot safety gate",kind=>{
 const s=snapshot();if(kind==="stale")s.expiresAt=1001;if(kind==="incomplete")s.complete=false;if(kind==="foreign")s.scope={...scope,orgId:"other"};
 expect(matchBaserowCompany({companyName:"Example LLC",companyPhone:"+12025550123",companyCity:"Austin"},s,scope,1001).status).toBe("pending");
});
