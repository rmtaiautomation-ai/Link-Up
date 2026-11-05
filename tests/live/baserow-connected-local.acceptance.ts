import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import path from "node:path";
import {createHmac} from "node:crypto";
import {createServer,type Server} from "node:http";
import {expect,test,vi} from "vitest";
import {createServer as createViteServer,type ViteDevServer} from "vite";
import {chromium,type Browser} from "playwright";
import tailwind from "@tailwindcss/postcss";
import type {PGlite} from "@electric-sql/pglite";
import {createBaserowWorkerTestDb,baserowWorkerSqlTransport} from "../policy/baserow-worker-sql-fixture";
import {calcomSqlTransport} from "../policy/calcom-sql-fixture";
import {BaserowClient,BaserowError,reviewedBaserowSchemaHash} from "@/lib/baserow/client";
import {REVIEWED_BASEROW_ORIGIN} from "@/lib/baserow/schema";
import {runBaserowWorker} from "@/lib/baserow/worker";
import {runCompanyProfileWorker} from "@/lib/baserow/profile-worker";
import type {CompanyField} from "@/lib/baserow/model";
const org="a0000000-0000-4000-8000-000000000001",source="b0000000-0000-4000-8000-000000000001",actor="c0000000-0000-4000-8000-000000000001";
let db:PGlite,clientId="",queue:Promise<unknown>=Promise.resolve();const sqlTrace:unknown[]=[];
const state=vi.hoisted(()=>({allowed:true}));
vi.mock("@/lib/auth/access",()=>({getAccessState:async()=>state.allowed?{kind:"allowed",membership:{orgId:org,role:"administrator"}}:{kind:"signed-out"}}));
vi.mock("next/cache",()=>({revalidatePath:()=>{}}));
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_ORG_ID:org,CALCOM_WEBHOOK_SECRET:"isolated-phase8-hook-secret"})}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>userDb()}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({...calcomSqlTransport(db),rpc:(name:string,args:Record<string,unknown>)=>roleWork("service_role",async()=>{const r=await baserowWorkerSqlTransport(db).rpc(name,args);sqlTrace.push({role:"service_role",name,errorCode:r.error&&typeof r.error==="object"&&"code" in r.error?String(r.error.code):null,result:typeof r.data==="string"?r.data:typeof r.data});return r;})})}));
vi.mock("@/lib/daily/booking-poc",()=>({DailyBookingError:class extends Error{},provisionDailyBookingPoc:async()=>null,reconcileDailyBooking:async()=>null}));
import {POST as webhook} from "@/app/api/webhooks/calcom/route";
import {findBaserowCompany,importBaserowCompany,saveCompanyCorrection,refreshCompanyProfile,refreshCompanyResearch,getCompanyResearch} from "@/lib/baserow/actions";
function roleWork<T>(role:string,work:()=>PromiseLike<T>):Promise<T>{const result=queue.then(async()=>{
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[role==="authenticated"?actor:""]);await db.exec(`set role ${role}`);
  try{return await work();}finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}
});queue=result.catch(()=>{});return result;}
function userDb(){return {rpc:(name:string,args:Record<string,unknown>)=>roleWork("authenticated",async()=>{const r=await baserowWorkerSqlTransport(db).rpc(name,args);sqlTrace.push({role:"authenticated",name,errorCode:r.error&&typeof r.error==="object"&&"code" in r.error?String(r.error.code):null,result:typeof r.data});return r;}),from(table:string){
  if(!["clients","crm_client_company_links","crm_company_profiles"].includes(table))throw Error("Unexpected local read table");
  let columns="*";const conditions:string[]=[],values:unknown[]=[];const identifier=(v:string)=>{if(!/^[a-z_]+$/.test(v))throw Error("Invalid local column");return '"'+v+'"';};
  const q={select(v:string){columns=v.split(",").map(identifier).join(",");return q;},eq(key:string,value:unknown){values.push(value);conditions.push(identifier(key)+"=$"+values.length);return q;},
    async maybeSingle(){return roleWork("authenticated",async()=>{try{const rows=await db.query(`select ${columns} from ${table}${conditions.length?" where "+conditions.join(" and "):""}`,values);return {data:rows.rows[0]??null,error:null};}catch(error){sqlTrace.push({table,errorCode:error&&typeof error==="object"&&"code" in error?String(error.code):"local_read_failed"});return {data:null,error:{code:"local_read_failed"}};}});}};return q;
}};}

test.skipIf(process.env.BASEROW_READ_ONLY_PROBE!=="true")("actual source → local signed booking → real actions/SQL/browser with retained identity and history",async()=>{
  const out="output/module13/single-refresh/connected-local",report:Record<string,unknown>={startedAt:new Date().toISOString(),timezone:"Asia/Manila",scope:"Real Baserow GET and guarded public website reads; actual component/actions/workers and local SQL. Fixture authentication/navigation and signed webhook replay, not a real vendor booking or Next deployment.",sourceRowId:348,sourceMutations:0,hostedDatabaseMutations:0,externalBookingsCreated:0,paidAiCalls:0,checks:[],requests:[]};
  const checks=report.checks as string[],requests=report.requests as {method:string;path:string;status:number|null;durationMs:number;errorName?:string}[];
  let server:Server|undefined,vite:ViteDevServer|undefined,browser:Browser|undefined;const nativeFetch=globalThis.fetch;sqlTrace.length=0;
  const config={orgId:org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:process.env.BASEROW_API_TOKEN??""};
  const readOnlyFetch:typeof fetch=async(input,init)=>{const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    if(url.origin!==REVIEWED_BASEROW_ORIGIN||(init?.method??"GET")!=="GET")throw new Error("Source read-only boundary");
    const started=Date.now();try{const response=await nativeFetch(input,init);requests.push({method:"GET",path:url.pathname,status:response.status,durationMs:Date.now()-started});return response;}
    catch(error){requests.push({method:"GET",path:url.pathname,status:null,durationMs:Date.now()-started,errorName:error instanceof Error?error.name:"unknown"});throw error;}};
  vi.stubGlobal("fetch",readOnlyFetch);
  try{
    db=await createBaserowWorkerTestDb();
    await db.exec("drop function can_manage_client_pipeline(uuid);create function can_manage_client_pipeline(p_client_id uuid) returns boolean language sql stable security definer as $$select exists(select 1 from clients c join org_members m on m.org_id=c.org_id where c.id=p_client_id and m.user_id=auth.uid() and m.role='administrator' and m.status='active' and m.removed_at is null)$$;");
    for(const file of ["20261030000100_baserow_crm_controls.sql","20261030000200_baserow_company_profiles.sql","20261030000300_baserow_booking_identifiers.sql","20261105000100_baserow_company_phone_city_policy.sql"])await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
    await db.query("insert into organizations(id) values($1)",[org]);await db.query("insert into profiles values($1)",[actor]);await db.query("insert into org_members values($1,$2,'administrator','active',null)",[org,actor]);
    await db.query("insert into crm_baserow_sources(id,org_id,instance_origin,database_id,company_table_id,enabled,profiles_enabled,starts_at,schema_hash) values($1,$2,$3,263,847,true,true,now()-interval '1 hour',$4)",[source,org,config.origin,reviewedBaserowSchemaHash()]);
    for(const [key,value] of Object.entries({BASEROW_CRM_ENABLED:"true",BASEROW_PROFILES_ENABLED:"true",BASEROW_ORG_ID:org,BASEROW_API_BASE_URL:config.origin,BASEROW_DATABASE_ID:"263",BASEROW_TABLE_ID:"847"}))vi.stubEnv(key,value);
    // This historical real-source fixture deliberately keeps legacy automatic-job policy; new-policy cases have dedicated SQL tests.
    const adapter=new BaserowClient(config);
    const company=await adapter.companyById(org,348).catch(async error=>{
      if(!(error instanceof BaserowError)||!["timeout","unavailable"].includes(error.code))throw error;
      report.initialSourceReadRetry=error.code;await new Promise(resolve=>setTimeout(resolve,15000));return adapter.companyById(org,348);
    });
    expect(company.name).toBe("Dummy Test Roofing");expect(company.archived).toBe(false);report.sourceName=company.name;report.sourceWebsite=company.website;
    const stamp=Date.now()-60000;
    async function deliver(event:string,uid:string,extra:Record<string,unknown>={},offset=0){const raw=JSON.stringify({triggerEvent:event,createdAt:new Date(stamp+offset).toISOString(),payload:{uid,title:"Phase 8 isolated acceptance",type:"qa-isolated",startTime:new Date(Date.now()+86400000).toISOString(),endTime:new Date(Date.now()+90000000).toISOString(),attendees:[{name:"Local QA Contact",email:"phase8-local@example.test",timeZone:"UTC"}],responses:{company:{label:"Company",value:company.name}},...extra}});
      return webhook(new Request("http://localhost/api/webhooks/calcom",{method:"POST",body:raw,headers:{"x-cal-signature-256":createHmac("sha256","isolated-phase8-hook-secret").update(raw).digest("hex")}}));}
    expect((await deliver("BOOKING_CREATED","phase8-local")).status).toBe(200);clientId=String((await db.query<{client_id:string}>("select client_id from meetings")).rows[0]!.client_id);
    const transport=baserowWorkerSqlTransport(db),attempts:unknown[]=[];report.enrichmentAttempts=attempts;
    let enrichmentResult:Awaited<ReturnType<typeof runBaserowWorker>>|undefined;
    for(let attempt=0;attempt<3;attempt++){
      enrichmentResult=await runBaserowWorker(transport,config,{adapter});
      const job=(await db.query<{error_code:string|null;delay:number}>("select error_code,greatest(0,ceil(extract(epoch from next_attempt_at-clock_timestamp())))::int delay from crm_baserow_jobs where kind in ('match','refresh') order by created_at desc,id desc limit 1")).rows[0];
      attempts.push({result:enrichmentResult,errorCode:job?.error_code??null,nextDelaySeconds:job?.delay??null});
      if(enrichmentResult.status!=="retry"||attempt===2||!job||job.delay>45)break;
      await new Promise(resolve=>setTimeout(resolve,(job.delay+1)*1000));
    }
    expect(enrichmentResult?.status).toBe("completed");
    expect((await db.query("select source_row_id from crm_company_profiles")).rows).toEqual([{source_row_id:348}]);checks.push("Signed local booking replay auto-matches the actual complete source index and imports exact row 348");
    report.importCounts=(await db.query("select jsonb_array_length(imported_contacts)::int contacts,jsonb_array_length(imported_outreach)::int outreach,jsonb_array_length(imported_activities)::int activities from crm_company_profiles")).rows[0];
    expect((report.importCounts as {contacts:number}).contacts).toBeGreaterThan(0);expect((report.importCounts as {outreach:number}).outreach).toBeGreaterThan(0);
    const profileResult=await runCompanyProfileWorker(transport,config);report.profileResult=profileResult;
    const savedProfile=(await db.query<{profile_status:string;profile_source_kind:string|null;profile_source_urls:string[];characters:number|null;profile_error_code:string|null}>("select profile_status,profile_source_kind,profile_source_urls,length(profile_summary)::int characters,profile_error_code from crm_company_profiles")).rows[0]!;report.profile=savedProfile;
    checks.push(profileResult.status==="completed"?"Guarded website fallback publishes a source excerpt with URLs":"Website fallback records a safe unavailable/retry result; positive website acceptance remains pending");
    const root=path.resolve("tests/fixtures/baserow-connected");
    vite=await createViteServer({configFile:false,root,css:{postcss:{plugins:[tailwind()]}},resolve:{alias:[{find:"@/lib/baserow/actions",replacement:path.join(root,"actions.ts")},{find:"next/navigation",replacement:path.join(root,"navigation.ts")},{find:"@",replacement:path.resolve(".")}]},server:{middlewareMode:true,fs:{allow:[path.resolve(".")]}}});
    server=createServer((req,res)=>{void(async()=>{
      if(req.url==="/qa/view"){res.setHeader("Content-Type","application/json");res.end(JSON.stringify(await getCompanyResearch(clientId)));return;}
      if(req.url==="/qa/action"&&req.method==="POST"){
        let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>65536)throw Error("Local request cap");}const {name,args}=JSON.parse(raw) as {name:string;args:unknown[]};let result:unknown;
        if(name==="find")result=await findBaserowCompany(String(args[0]),String(args[1]),Number(args[2]));
        else if(name==="import")result=await importBaserowCompany(String(args[0]),args[1] as "select"|"refresh",args[2] as number|null,Number(args[3]),args[4]===true);
        else if(name==="correct")result=await saveCompanyCorrection(String(args[0]),args[1] as CompanyField,args[2] as string|null,args[3]===true,Number(args[4]));
        else if(name==="profile")result=await refreshCompanyProfile(String(args[0]),Number(args[1]));
        else if(name==="refresh"){
          result=await refreshCompanyResearch(String(args[0]),Number(args[1]),args[2] as {search?:string;rowId?:number;confirmReplace?:boolean});
          if((result as {ok:boolean;data?:{state:string}}).ok&&(result as {data:{state:string}}).data.state==="pending")
            report.manualProfileResult=await runCompanyProfileWorker(transport,config);
        }else throw Error("Unknown local action");
        const publicResult=result as {ok?:boolean;error?:string};if(!Array.isArray(report.actionResults))report.actionResults=[];(report.actionResults as unknown[]).push({name,ok:publicResult.ok,error:publicResult.error??null});
        res.setHeader("Content-Type","application/json");res.end(JSON.stringify(result));return;
      }vite!.middlewares(req,res,()=>{res.statusCode=404;res.end();});
    })().catch(()=>{res.statusCode=500;res.end("Isolated request failed");});});
    await new Promise<void>(resolve=>server!.listen(0,"127.0.0.1",resolve));const address=server.address();if(!address||typeof address==="string")throw Error("No local port");const origin=`http://127.0.0.1:${address.port}`;
    browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1365,height:1000}}),pageErrors:string[]=[],browserLeaks:string[]=[];
    page.on("pageerror",error=>pageErrors.push(error.message));await page.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    page.on("response",response=>{if(response.url().includes("/qa/"))void response.text().then(text=>{if(text.includes(config.token))browserLeaks.push("source_token_in_response");}).catch(()=>{});});
    await page.goto(origin+"/?client="+clientId);await page.getByRole("heading",{name:"Company research"}).waitFor();await page.getByText("Review company match",{exact:true}).click();
    await page.getByLabel("Company name",{exact:true}).fill(company.name);await page.getByRole("button",{name:"Refresh",exact:true}).click();await page.getByRole("radio").or(page.getByRole("alert")).first().waitFor({timeout:45000});
    if(await page.getByRole("alert").count())throw Error("Connected Find action failed; see sanitized action/SQL evidence");
    await new Promise(resolve=>setTimeout(resolve,2100));await page.getByRole("radio").check();
    const actionResponse=(name:string)=>page.waitForResponse(response=>response.url().endsWith("/qa/action")&&response.request().postDataJSON()?.name===name,{timeout:45000});
    await db.exec("update crm_baserow_jobs set created_at=now()-interval '11 seconds' where kind='profile'");
    const selection=actionResponse("refresh");await page.getByRole("button",{name:"Refresh",exact:true}).click();expect((await(await selection).json()).ok).toBe(true);
    await expect.poll(async()=>page.getByRole("button",{name:"Refresh",exact:true}).isEnabled(),{timeout:15000,interval:500}).toBe(true);
    checks.push("Actual browser Refresh finds and explicitly selects the source, then imports and queues a profile through real actions/SQL");
    // A source refresh must retain a real correction created through the UI.
    await page.getByText("Correct company information",{exact:true}).click();await page.getByLabel("Field to correct").selectOption("city");await page.getByLabel(/Your value/).fill("Phase 8 local correction");
    const corrected=actionResponse("correct");await page.getByRole("button",{name:"Save correction"}).click();expect((await(await corrected).json()).ok).toBe(true);
    await page.getByTestId("saved-revision").filter({hasText:"Saved revision: 4"}).waitFor();await page.getByText("Phase 8 local correction",{exact:true}).first().waitFor();await new Promise(resolve=>setTimeout(resolve,2100));
    await db.exec("update crm_baserow_jobs set created_at=now()-interval '11 seconds' where kind='profile'");
    const refreshed=actionResponse("refresh");await page.getByRole("button",{name:"Refresh",exact:true}).click();expect((await(await refreshed).json()).ok).toBe(true);
    await expect.poll(async()=>page.getByRole("button",{name:"Refresh",exact:true}).isEnabled(),{timeout:15000,interval:500}).toBe(true);
    await page.getByText("Phase 8 local correction",{exact:true}).first().waitFor();checks.push("One browser Refresh preserves the correction and processes profile work; automatic status checks finish without another button");
    await page.reload();await page.getByRole("heading",{name:"Company research"}).waitFor();await page.screenshot({path:out+"/connected-browser.png",fullPage:true,mask:[page.getByText(/Research\/contact email:/)]});
    const beforeIds=(await db.query("select id,client_id from meetings")).rows;expect((await deliver("BOOKING_CREATED","phase8-local")).status).toBe(200);expect((await db.query("select id,client_id from meetings")).rows).toEqual(beforeIds);
    expect((await deliver("BOOKING_RESCHEDULED","phase8-rotated",{rescheduleUid:"phase8-local",startTime:new Date(Date.now()+172800000).toISOString(),endTime:new Date(Date.now()+176400000).toISOString()},2000)).status).toBe(200);expect((await db.query("select id,client_id from meetings")).rows).toEqual(beforeIds);
    const history=(await db.query("select imported_contacts,imported_outreach,imported_activities from crm_company_profiles")).rows;
    expect((await deliver("BOOKING_CANCELLED","phase8-rotated",{},4000)).status).toBe(200);expect((await db.query("select imported_contacts,imported_outreach,imported_activities from crm_company_profiles")).rows).toEqual(history);checks.push("Local signed replay, UID rotation and cancellation retain exact meeting/client IDs and imported history");
    state.allowed=false;const requestCount=requests.length;expect((await findBaserowCompany(clientId,company.name,Number((await db.query<{revision:number}>("select revision from crm_client_company_links")).rows[0]!.revision))).ok).toBe(false);expect(requests.length).toBe(requestCount);checks.push("Signed-out action denied before any vendor read");
    expect(pageErrors).toEqual([]);expect(browserLeaks).toEqual([]);report.pageErrors=pageErrors;report.browserLeaks=browserLeaks;report.auditActions=(await db.query("select action,count(*)::int events from audit_log group by action order by action")).rows;
    report.passed=true;report.liveWebsiteProfilePassed=profileResult.status==="completed"&&savedProfile.profile_source_kind==="website";
  }catch(error){report.passed=false;report.errorCode=error instanceof BaserowError?error.code:error instanceof Error?error.name:"acceptance_failed";throw error;
  }finally{state.allowed=true;report.sqlTrace=sqlTrace;vi.unstubAllEnvs();vi.unstubAllGlobals();await browser?.close();await vite?.close();if(server)await new Promise<void>(resolve=>server!.close(()=>resolve()));await db?.close();report.finishedAt=new Date().toISOString();report.localDatabaseDiscarded=true;mkdirSync(out,{recursive:true});writeFileSync(out+"/connected-source-local-browser.json",JSON.stringify(report,null,2)+"\n");}
},180000);
