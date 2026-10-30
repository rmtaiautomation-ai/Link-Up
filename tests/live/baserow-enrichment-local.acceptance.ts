import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { BaserowClient, BaserowError, reviewedBaserowSchemaHash } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
import { runBaserowWorker } from "@/lib/baserow/worker";
import { createBaserowWorkerTestDb, baserowWorkerSqlTransport } from "../policy/baserow-worker-sql-fixture";

// Explicit opt-in, outside the ordinary regression glob. Baserow GET only;
// booking/import/audit writes exist solely in a discarded local PGlite database.
test.skipIf(process.env.BASEROW_READ_ONLY_PROBE!=="true")("real Baserow reads enrich a local atomic booking and audit without hosted writes",async()=>{
  const org="a0000000-0000-4000-8000-000000000001",source="b0000000-0000-4000-8000-000000000001";
  const config={orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:process.env.BASEROW_API_TOKEN??""};
  const report:Record<string,unknown>={startedAt:new Date().toISOString(),scope:"Actual Baserow GET plus ephemeral local SQL booking/enrichment; no hosted mutations",requests:[]};
  const requests=report.requests as {method:string;path:string;httpStatus:number}[];
  const readOnlyFetch:typeof fetch=async(input,init)=>{
    const url=new URL(String(input));if(init?.method!=="GET"||url.origin!==REVIEWED_BASEROW_ORIGIN)throw new Error("Read-only source boundary");
    const response=await fetch(input,init);requests.push({method:"GET",path:url.pathname,httpStatus:response.status});return response;
  };
  const db=await createBaserowWorkerTestDb();
  try{
    const adapter=new BaserowClient(config,{fetch:readOnlyFetch});
    const company=await adapter.companyById(org,54);expect(company.archived).toBe(false);
    await db.query("insert into organizations(id) values($1)",[org]);
    await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,starts_at,schema_hash) values($1,$2,$3,263,847,true,now()-interval '1 hour',$4)",[source,org,config.origin,reviewedBaserowSchemaHash()]);
    const transport=baserowWorkerSqlTransport(db);
    const saved=await transport.rpc("create_calcom_booking",{p_org_id:org,p_booking_uid:"local-only-source-read-case",p_attendee_email:"local-only@example.test",p_attendee_name:"Local fixture",
      p_company:company.name,p_event_at:new Date().toISOString(),p_title:"Local only",p_starts_at:new Date(Date.now()+86400000).toISOString(),
      p_ends_at:new Date(Date.now()+90000000).toISOString(),p_timezone:"UTC",p_notes:"Local only",p_team_id:null,p_room_id:"local-only-room"});
    expect(saved.error).toBeNull();
    const before=JSON.stringify((await db.query("select (select jsonb_agg(c) from clients c) clients,(select jsonb_agg(m) from meetings m) meetings,(select jsonb_agg(e) from booking_email_jobs e) emails")).rows);
    const result=await runBaserowWorker(transport,config,{adapter});expect(result.status).toBe("completed");
    expect(await runBaserowWorker(transport,config,{adapter})).toEqual({status:"idle",claimed:0});
    expect(JSON.stringify((await db.query("select (select jsonb_agg(c) from clients c) clients,(select jsonb_agg(m) from meetings m) meetings,(select jsonb_agg(e) from booking_email_jobs e) emails")).rows)).toBe(before);
    const profiles=await db.query<{source_row_id:number;sync_status:string;contacts:number;outreach:number;activities:number}>("select source_row_id,sync_status,jsonb_array_length(imported_contacts) contacts,jsonb_array_length(imported_outreach) outreach,jsonb_array_length(imported_activities) activities from crm_company_profiles");
    expect(profiles.rows).toHaveLength(1);expect(profiles.rows[0]!.source_row_id).toBe(54);expect(profiles.rows[0]!.sync_status).toBe("current");
    const audits=await db.query("select action from audit_log");expect(audits.rows).toEqual([{action:"crm.baserow_job_finished"}]);
    Object.assign(report,{passed:true,workerResult:result,importedCompany:profiles.rows[0],localAuditEvents:audits.rows.length,bookingAndEmailsUnchanged:true,
      sourceMutations:0,hostedDatabaseMutations:0,externalEmailsSent:0});
  }catch(error){Object.assign(report,{passed:false,errorCode:error instanceof BaserowError?error.code:"local_acceptance_failed"});throw error;
  }finally{await db.close();mkdirSync("output/module13/phase4",{recursive:true});report.finishedAt=new Date().toISOString();writeFileSync("output/module13/phase4/live-read-local-import.json",JSON.stringify(report,null,2)+"\n");}
},60000);
