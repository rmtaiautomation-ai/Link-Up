import { readFileSync } from "node:fs";
import { afterAll,beforeAll,beforeEach,expect,test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createBaserowWorkerTestDb,baserowWorkerSqlTransport } from "./baserow-worker-sql-fixture";
import { buildBaserowImport } from "@/lib/baserow/worker";
import { reviewedBaserowSchemaHash,type MappedCompanySource } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
const org="a0000000-0000-4000-8000-000000000001",foreign="a0000000-0000-4000-8000-000000000002";
const client="b0000000-0000-4000-8000-000000000001",other="b0000000-0000-4000-8000-000000000002";
const source="c0000000-0000-4000-8000-000000000001",team="c0000000-0000-4000-8000-000000000002";
const admin="d0000000-0000-4000-8000-000000000001",member="d0000000-0000-4000-8000-000000000002",outsider="d0000000-0000-4000-8000-000000000003",suspended="d0000000-0000-4000-8000-000000000004";
const migration=readFileSync("supabase/migrations/20261030000100_baserow_crm_controls.sql","utf8");
const upgrade=readFileSync("supabase/migrations/20261105000100_baserow_company_phone_city_policy.sql","utf8");
let db:PGlite;
const rows=async<T=Record<string,unknown>>(sql:string,args:unknown[]=[])=> (await db.query<T>(sql,args)).rows;
const rpc=async(name:string,args:Record<string,unknown>)=>await baserowWorkerSqlTransport(db).rpc(name,args);
async function asUser<T>(uid:string,work:()=>Promise<T>){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec("set role authenticated");try{return await work();}finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}}
async function begin(kind="select",rev=0,uid=admin,id=client){return asUser(uid,async()=>rpc("begin_crm_baserow_manual",{p_client_id:id,p_kind:kind,p_expected_revision:rev}));}
const imported=(id=54,revision=0,name="Source Company")=>buildBaserowImport({id,name,phone:"+12125550123",researchEmail:"mixed@example.test",archived:false,
  ownerFirstName:null,ownerLastName:null,city:"Source city",region:null,country:"US",website:"https://example.test",domain:"example.test",industry:null,subIndustry:null,
  preparedSummary:null,researchNotes:null,personalization:null,contactIds:[],outreachIds:[],activityIds:[]} as MappedCompanySource,revision,{contacts:[],outreach:[],activities:[]});
async function finish(token:unknown,value:unknown=imported(),replace=false,error:string|null=null){return rpc("finish_crm_baserow_manual",{p_client_id:client,p_token:token,p_import:value,p_replace:replace,p_error:error});}
async function start(kind="select",rev=0){const r=await begin(kind,rev);if(r.error)throw r.error;return r.data as {token:string};}
async function cooldown(){await db.exec("update crm_baserow_manual_requests set requested_at=now()-interval '3 seconds'");}
beforeAll(async()=>{
  db=await createBaserowWorkerTestDb();await db.exec(`alter table clients add column responsible_team_id uuid;
    create table permission_fixture(user_id uuid,key text);
    create function has_permission(p_org uuid,p_key text) returns boolean language sql stable security definer as $$select is_org_member(p_org) and exists(select 1 from permission_fixture where user_id=auth.uid() and key=p_key)$$;`);
  const core=readFileSync("supabase/migrations/20261014000100_module12_manual_client_pipeline.sql","utf8");
  await db.exec(core.match(/create or replace function public.can_manage_client_pipeline\([\s\S]*?\$\$;/)![0]);
  await db.exec(migration);
  await db.exec(readFileSync("supabase/migrations/20261030000200_baserow_company_profiles.sql","utf8"));
  await db.exec(readFileSync("supabase/migrations/20261030000300_baserow_booking_identifiers.sql","utf8"));
  await db.exec(upgrade);
});
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
  await db.exec(upgrade);
  await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);truncate organizations,profiles,permission_fixture,teams,team_members,clients,meetings,org_members cascade");
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);
  for(const [user,role,status,tenant] of [[admin,"administrator","active",org],[member,"team_member","active",org],[outsider,"administrator","active",foreign],[suspended,"administrator","suspended",org]]){
    await db.query("insert into profiles(id) values($1)",[user]);await db.query("insert into org_members values($1,$2,$3,$4,null)",[tenant,user,role,status]);await db.query("insert into permission_fixture values($1,'teams.manage_clients')",[user]);
  }
  await db.query("insert into teams values($1,$2,null)",[team,org]);await db.query("insert into team_members values($1,$2,null)",[team,member]);
  await db.query("insert into clients(id,org_id,name,email,company_name,responsible_team_id) values($1,$2,'Booking Contact','booker@example.test','Local name',$3),($4,$5,'Foreign','foreign@example.test','Foreign name',null)",[client,org,team,other,foreign]);
  await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,schema_hash,enabled,starts_at) values($1,$2,$3,263,847,$4,true,now())",[source,org,REVIEWED_BASEROW_ORIGIN,reviewedBaserowSchemaHash()]);
});

test("verified Refresh reservation records company evidence and audits the original actor",async()=>{
 const input={companyName:"Local name",companyPhone:"+12125550123",companyCity:"Source city",policyVersion:"company-name-phone-city-v1",selectionMode:"explicit"};
 const r=await asUser(admin,()=>rpc("begin_crm_baserow_verified_manual",{p_client_id:client,p_kind:"select",p_expected_revision:0,p_input:input}));
 expect(r.error).toBeNull();expect((await rows("select verification_input from crm_baserow_manual_requests"))[0]).toEqual({verification_input:input});
 expect((await finish((r.data as {token:string}).token)).data).toBe("completed");
 expect((await rows("select actor_user_id,metadata->'verification' as verification from audit_log"))[0]).toEqual({actor_user_id:admin,verification:input});
});

test("company answer reader returns only the latest authorized company-specific context",async()=>{
 const b=await rpc("create_calcom_booking_with_company_details",{p_org_id:org,p_booking_uid:"qa-company-answers",p_attendee_email:"booker@example.test",p_attendee_name:"Booking Contact",p_company:"Local name",p_event_at:new Date().toISOString(),p_title:"QA",p_starts_at:new Date(Date.now()+86400000).toISOString(),p_ends_at:new Date(Date.now()+90000000).toISOString(),p_timezone:"UTC",p_notes:"",p_team_id:null,p_room_id:"qa",p_details:{companyPhone:"+12125550123",companyCity:"Austin",companyEmail:"company@example.test"}});
 expect(b.error).toBeNull();
 const r=await asUser(admin,()=>rpc("read_crm_baserow_company_answers",{p_client_id:client}));
 expect(r.data).toEqual({companyPhone:"+12125550123",companyCity:"Austin"});
 expect((await asUser(outsider,()=>rpc("read_crm_baserow_company_answers",{p_client_id:client}))).error).toHaveProperty("code","42501");
 await db.query("update crm_baserow_sources set protected_client_ids=array[$1::uuid] where id=$2",[client,source]);
 expect((await asUser(admin,()=>rpc("read_crm_baserow_company_answers",{p_client_id:client}))).error).toHaveProperty("code","42501");
});

test("verified entry point rejects foreign callers, forged metadata and public service access",async()=>{
 const input={companyName:"Local name",policyVersion:"company-name-phone-city-v1",selectionMode:"automatic"};
 for(const uid of [outsider,suspended])expect((await asUser(uid,()=>rpc("begin_crm_baserow_verified_manual",{p_client_id:client,p_kind:"select",p_expected_revision:0,p_input:input}))).error).toHaveProperty("code","42501");
 expect((await asUser(admin,()=>rpc("begin_crm_baserow_verified_manual",{p_client_id:client,p_kind:"select",p_expected_revision:0,p_input:{...input,actorId:admin}}))).error).toHaveProperty("code","22023");
 const rights=await rows("select has_function_privilege('anon','public.read_crm_baserow_company_answers(uuid)','execute') anon,has_function_privilege('service_role','public.begin_crm_baserow_verified_manual(uuid,text,bigint,jsonb)','execute') service,has_function_privilege('authenticated','public.begin_crm_baserow_verified_manual(uuid,text,bigint,jsonb)','execute') auth");
 expect(rights).toEqual([{anon:false,service:false,auth:true}]);
});
test("manual selection imports and audits the real actor without changing a historical client",async()=>{
  const before=await rows("select * from clients order by id"),request=await start();expect((await finish(request.token)).data).toBe("completed");
  expect(await rows("select * from clients order by id")).toEqual(before);
  expect(await rows("select match_status,match_method,field_overrides from crm_client_company_links")).toEqual([{match_status:"linked",match_method:"manual",field_overrides:{company_name:"Local name"}}]);
  expect(await rows("select actor_user_id,action from audit_log")).toEqual([{actor_user_id:admin,action:"crm.baserow_manual_select"}]);
  expect((await finish(request.token)).data).toBe("expired");
  const beforeReapply=await rows("select * from crm_client_company_links");await db.exec(migration);expect(await rows("select * from crm_client_company_links")).toEqual(beforeReapply);
});
test.each([outsider,suspended])("foreign/suspended actor cannot begin (%s)",async uid=>{expect((await begin("search",0,uid)).error).toHaveProperty("code","42501");expect(await rows("select * from crm_baserow_manual_requests")).toEqual([]);});
test("assigned team member can act; removal of team permission denies new and in-flight reads",async()=>{
  const r=await begin("search",0,member);expect(r.error).toBeNull();await db.query("update team_members set removed_at=now() where user_id=$1",[member]);
  expect((await finish((r.data as {token:string}).token,null)).error).toHaveProperty("code","42501");expect((await begin("search",0,member)).error).toHaveProperty("code","42501");
});
test("foreign client identity is denied before any request token is reserved",async()=>{expect((await begin("search",0,admin,other)).error).toHaveProperty("code","42501");});
test.each(["archive","protect","duplicate","disable","override","source_version"])("%s during retrieval prevents publishing",async change=>{
  if(change==="override"){const first=await start();await finish(first.token);await cooldown();}
  const r=await start(change==="override"?"refresh":"select",change==="override"?1:0);
  if(change==="archive")await db.query("update clients set is_archived=true where id=$1",[client]);
  if(change==="protect")await db.query("update crm_baserow_sources set protected_client_ids=array[$1::uuid] where id=$2",[client,source]);
  if(change==="duplicate")await db.query("insert into clients(org_id,email,name) values($1,' BOOKER@example.test ','Duplicate')",[org]);
  if(change==="disable")await db.query("update crm_baserow_sources set enabled=false where id=$1",[source]);
  if(change==="override")await db.query("update crm_client_company_links set field_overrides=field_overrides||'{\"city\":\"Correction\"}' where client_id=$1",[client]);
  if(change==="source_version")await db.query("update crm_baserow_sources set mapping_version=2 where id=$1",[source]);
  expect((await finish(r.token,imported(54,change==="override"?2:0))).data).toBe("stale");
});
test("actor suspension during retrieval denies service completion and preserves claim identity settings",async()=>{
  const r=await start();await db.query("update org_members set status='suspended' where user_id=$1",[admin]);expect((await finish(r.token)).error).toHaveProperty("code","42501");
  expect((await rows<{sub:string}>("select current_setting('request.jwt.claim.sub',true) sub"))[0]!.sub).toBe("");
  expect(await rows("select * from crm_company_profiles")).toEqual([]);
});
test("search completion rechecks access and cannot publish an import",async()=>{
  const r=await start("search");expect((await finish(r.token)).error).toHaveProperty("code","22023");expect((await finish(r.token,null)).data).toBe("completed");
  expect(await rows("select * from crm_client_company_links")).toEqual([]);
});
test("refresh cannot switch row; explicit replacement preserves corrections and history",async()=>{
  await finish((await start()).token);await cooldown();const refresh=await start("refresh",1);
  expect((await finish(refresh.token,imported(55,0))).error).toHaveProperty("code","PT409");await finish(refresh.token,null,false,"request_failed");await cooldown();
  const select=await start("select",1);expect((await finish(select.token,imported(55,0))).error).toHaveProperty("code","PT409");
  expect((await finish(select.token,imported(55,0),true)).data).toBe("completed");
  expect(await rows("select field_overrides,match_method from crm_client_company_links")).toEqual([{field_overrides:{company_name:"Local name"},match_method:"manual"}]);
  expect(await rows("select source_row_id from crm_company_profiles order by source_row_id")).toEqual([{source_row_id:54},{source_row_id:55}]);
});
test("missing row refresh marks state and preserves last good import",async()=>{
  await finish((await start()).token);await cooldown();const refresh=await start("refresh",1);
  expect((await finish(refresh.token,null,false,"source_missing")).data).toBe("failed");
  expect(await rows("select imported_city,sync_status,last_synced_at is not null last_good from crm_company_profiles")).toEqual([{imported_city:"Source city",sync_status:"source_missing",last_good:true}]);
});
test("expired tokens, double clicks, stale link versions and malformed imports cannot publish",async()=>{
  const r=await start();expect((await begin()).error).toHaveProperty("code","PT409");
  expect((await finish(r.token,{...imported(),unreviewed:"private"})).error).toHaveProperty("code","22023");
  await db.exec("update crm_baserow_manual_requests set expires_at=now()-interval '1 second'");expect((await finish(r.token)).data).toBe("expired");
  expect((await begin("select",99)).error).toHaveProperty("code","PT409");
});
test("shared source-company revision changes invalidate a manual refresh",async()=>{
  await finish((await start()).token);await cooldown();const r=await start("refresh",1);
  await db.exec("update crm_company_profiles set imported_city='Newer import'");expect((await finish(r.token,imported(54,2))).data).toBe("stale");
});
test("anonymous/authenticated/service roles have only the intended narrow RPC access",async()=>{
  for(const role of ["anon","authenticated","service_role"]){await db.exec(`set role ${role}`);try{
    await expect(rows("select * from crm_baserow_manual_requests")).rejects.toHaveProperty("code","42501");
    expect((await rpc("crm_baserow_actor_can_manage",{p_actor:admin,p_client:client})).error).toHaveProperty("code","42501");
    if(role!=="authenticated")expect((await rpc("begin_crm_baserow_manual",{p_client_id:client,p_kind:"search",p_expected_revision:0})).error).toHaveProperty("code","42501");
    if(role!=="service_role")expect((await finish("e0000000-0000-4000-8000-000000000001")).error).toHaveProperty("code","42501");
  }finally{await db.exec("reset role");}}
});
