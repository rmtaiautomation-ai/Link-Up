import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { parse } from "dotenv";
import { createClient } from "@supabase/supabase-js";

// Default is read-only. --dispatch queues one bounded production cleanup request.
const dispatch=process.argv.includes("--dispatch");
if(process.argv.slice(2).some(arg=>arg!=="--dispatch"))throw Error("Use no arguments for readiness, or --dispatch for one bounded invocation.");
const env=parse(readFileSync(".env.local"));
const admin=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const anon=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const report={at:new Date().toISOString(),scope:"Readiness and recent HTTP outcomes; active schedule plus a distinct successful scheduled request must be observed before operational acceptance.",dispatchRequested:dispatch,configuredLocalSecret:Boolean(env.DAILY_LIFECYCLE_CRON_SECRET),checks:[]};
try{
  const service=await admin.rpc("read_daily_lifecycle_dispatch_health");
  report.checks.push({name:"hosted_dispatch_migration",passed:!service.error,errorCode:service.error?.code??null});
  if(!service.error)report.dispatchHealth=service.data;
  const schedule=await admin.rpc("read_daily_lifecycle_schedule_state");
  report.checks.push({name:"hosted_schedule_inspection",passed:!schedule.error,errorCode:schedule.error?.code??null});
  if(!schedule.error)report.scheduleState=schedule.data;
  const denied=await anon.rpc("read_daily_lifecycle_dispatch_health");
  report.checks.push({name:"anonymous_diagnostic_denial",passed:denied.error?.code==="42501",errorCode:denied.error?.code??null});
  const noAuth=await fetch("https://robots-helper-two.vercel.app/api/cron/daily-lifecycle",{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000)});
  report.checks.push({name:"public_worker_denial",passed:noAuth.status===401,httpStatus:noAuth.status});
  if(dispatch){
    if(service.error)throw Error("Apply the dispatch migration before activation verification.");
    const queued=await admin.rpc("dispatch_daily_lifecycle");
    report.checks.push({name:"one_dispatch_queued",passed:!queued.error,errorCode:queued.error?.code??null});
    if(!queued.error)report.requestId=queued.data;
  }
}catch{report.error="Readiness or dispatch verification is incomplete; inspect setup and retry.";}
report.passed=report.checks.length>=3&&report.checks.every(c=>c.passed)&&!report.error;
mkdirSync("output/daily-migration/phase8",{recursive:true});
writeFileSync("output/daily-migration/phase8/scheduler-readiness.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
if(!report.passed)process.exitCode=1;
