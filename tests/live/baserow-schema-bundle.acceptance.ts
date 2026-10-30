import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {expect,test} from "vitest";
import {createBaserowWorkerTestDb} from "../policy/baserow-worker-sql-fixture";
test("reviewed four-migration preparation bundle preserves rows, stays disabled and verifies grants",async()=>{
  const db=await createBaserowWorkerTestDb(),out="output/module13/phase8";
  const report:Record<string,unknown>={scope:"Actual reviewed SQL bundle in an ephemeral local database only",productionApplied:false};
  try{
    await db.exec("insert into organizations(id) values('a0000000-0000-4000-8000-000000000001');insert into clients(org_id,name,email,company_name,pipeline_stage) values('a0000000-0000-4000-8000-000000000001','Preserved local fixture','preserved@example.test','Local company','meeting_scheduled')");
    const before=(await db.query("select * from clients")).rows;await db.exec(readFileSync(out+"/PREPARE_MODULE13_ACCEPTANCE_SCHEMA.sql","utf8"));
    expect((await db.query("select * from clients")).rows).toEqual(before);
    const results=await db.exec(readFileSync(out+"/VERIFY_MODULE13_ACCEPTANCE_SCHEMA.sql","utf8"));
    expect(results[0]!.rows).toHaveLength(7);expect(results[0]!.rows.every(r=>r.rls_enabled===true)).toBe(true);
    expect(results[1]!.rows).toEqual([{configured_sources:0,company_links:0,enrichment_jobs:0}]);
    const functions=results[2]!.rows;expect(functions.every(r=>r.anon_execute===false)).toBe(true);
    expect(functions.filter(r=>r.authenticated_execute===true).map(r=>String(r.function_signature).split("(")[0]).sort()).toEqual(["begin_crm_baserow_manual","request_crm_company_profile"]);
    Object.assign(report,{passed:true,existingClientUnchanged:true,verification:results.map(r=>r.rows)});
  }catch(error){report.passed=false;report.errorName=error instanceof Error?error.name:"unknown";throw error;}
  finally{await db.close();mkdirSync(out,{recursive:true});writeFileSync(out+"/schema-bundle-verification.json",JSON.stringify(report,null,2)+"\n");}
});
