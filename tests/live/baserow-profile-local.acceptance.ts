import { readFileSync,mkdirSync,writeFileSync } from "node:fs";
import { expect,test } from "vitest";
import { BaserowClient,BaserowError,reviewedBaserowSchemaHash } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
import { buildCompanyProfile } from "@/lib/baserow/profile";
import { ProfileError } from "@/lib/baserow/profile-web";
import { runCompanyProfileWorker } from "@/lib/baserow/profile-worker";
import { createBaserowWorkerTestDb,baserowWorkerSqlTransport } from "../policy/baserow-worker-sql-fixture";
test.skipIf(process.env.BASEROW_READ_ONLY_PROBE!=="true")("real source/profile read with durable local-only publication and cache",async()=>{
  const org="a0000000-0000-4000-8000-000000000001",source="c0000000-0000-4000-8000-000000000001",client="b0000000-0000-4000-8000-000000000001",company="e0000000-0000-4000-8000-000000000001",actor="d0000000-0000-4000-8000-000000000001";
  const config={orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:process.env.BASEROW_API_TOKEN??""};
  const report:Record<string,unknown>={startedAt:new Date().toISOString(),scope:"Baserow GET and public website HTTPS reads; profile/queue/audit writes only in ephemeral PGlite",sourceMutations:0,hostedDatabaseMutations:0,paidAiRequests:0};
  const db=await createBaserowWorkerTestDb();
  try{
    const sourceCompany=await new BaserowClient(config).companyById(org,54);expect(sourceCompany.archived).toBe(false);
    report.sourceCompanyRowId=sourceCompany.id;report.websiteConfigured=Boolean(sourceCompany.website);
    await db.exec("create or replace function can_manage_client_pipeline(p_client uuid) returns boolean language sql stable security definer as $$select exists(select 1 from org_members where user_id=auth.uid() and status='active')$$;");
    for(const file of ["20261030000100_baserow_crm_controls.sql","20261030000200_baserow_company_profiles.sql"])await db.exec(readFileSync(`supabase/migrations/${file}`,"utf8"));
    await db.query("insert into organizations(id) values($1)",[org]);await db.query("insert into profiles values($1)",[actor]);await db.query("insert into org_members values($1,$2,'administrator','active',null)",[org,actor]);
    await db.query("insert into clients(id,org_id,name,email,company_name) values($1,$2,'Local only','local@example.test','Local correction')",[client,org]);
    await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,profiles_enabled,starts_at,schema_hash) values($1,$2,$3,263,847,true,true,now(),$4)",[source,org,config.origin,reviewedBaserowSchemaHash()]);
    await db.query("insert into crm_company_profiles(id,org_id,source_id,source_row_id,imported_company_name,imported_prepared_summary,imported_website_url) values($1,$2,$3,$4,$5,$6,$7)",[company,org,source,sourceCompany.id,sourceCompany.name,sourceCompany.preparedSummary,sourceCompany.website]);
    await db.query("insert into crm_client_company_links(client_id,org_id,source_id,company_id,match_status,match_method) values($1,$2,$3,$4,'linked','manual')",[client,org,source,company]);
    const rpc=baserowWorkerSqlTransport(db);
    const enqueue=async()=>{await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await db.exec("set role authenticated");
      try{const r=await rpc.rpc("request_crm_company_profile",{p_client_id:client,p_expected_revision:1});if(r.error)throw r.error;}finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}};
    await enqueue();let profileFailure:string|null=null;
    const result=await runCompanyProfileWorker(rpc,config,{build:async input=>{try{return await buildCompanyProfile(input);}catch(error){profileFailure=error instanceof ProfileError?error.code:"unexpected";throw error;}}});
    report.workerResult=result;report.failureCode=profileFailure;
    const p=(await db.query<{profile_status:string;profile_source_kind:string|null;profile_excerpt_kind:string|null;profile_source_urls:string[];chars:number;profile_error_code:string|null}>("select profile_status,profile_source_kind,profile_excerpt_kind,profile_source_urls,length(profile_summary) chars,profile_error_code from crm_company_profiles")).rows[0]!;
    report.profile=p;
    if(result.status==="completed"){
      await db.exec("update crm_baserow_jobs set created_at=now()-interval '20 seconds'");await enqueue();let called=false;
      const repeat=await runCompanyProfileWorker(rpc,config,{build:async()=>{called=true;throw Error('Cache missed');}});expect(called).toBe(false);expect(repeat).toMatchObject({status:"completed",reused:true});report.cachedReplay=repeat;
    }else{expect(["retry","failed"]).toContain(result.status);expect(p.profile_error_code??profileFailure).not.toBeNull();}
    report.passed=true;report.liveWebsiteSuccess=result.status==="completed"&&p.profile_source_kind==="website";
    report.localAuditEvents=(await db.query<{n:number}>("select count(*)::int n from audit_log")).rows[0]!.n;
  }catch(error){report.passed=false;report.errorCode=error instanceof ProfileError||error instanceof BaserowError?error.code:"source_or_local_acceptance_failed";throw error;
  }finally{await db.close();report.finishedAt=new Date().toISOString();mkdirSync("output/module13/phase6",{recursive:true});writeFileSync("output/module13/phase6/live-read-local-profile.json",JSON.stringify(report,null,2)+"\n");}
},60000);

test.skipIf(process.env.BASEROW_READ_ONLY_PROBE!=="true")("native HTTPS transport extracts an official public website without credentials",async()=>{
  const report:Record<string,unknown>={startedAt:new Date().toISOString(),scope:"Standalone official Node.js public-site transport check; not a Baserow prospect or production CRM test",url:"https://nodejs.org/en/about",paidAiRequests:0,hostedDatabaseMutations:0};
  try{
    const profile=await buildCompanyProfile({name:"Node.js",rowId:1,preparedSummary:null,aboutText:null,website:"https://nodejs.org/en/about"});
    expect(profile.sourceKind).toBe("website");expect(profile.summary.length).toBeGreaterThanOrEqual(120);
    Object.assign(report,{passed:true,sourceUrls:profile.sourceUrls,excerptCharacters:profile.summary.length,contentHash:profile.contentHash});
  }catch(error){Object.assign(report,{passed:false,errorCode:error instanceof ProfileError?error.code:"transport_failed"});throw error;
  }finally{report.finishedAt=new Date().toISOString();mkdirSync("output/module13/phase6",{recursive:true});writeFileSync("output/module13/phase6/live-public-website-transport.json",JSON.stringify(report,null,2)+"\n");}
},30000);
