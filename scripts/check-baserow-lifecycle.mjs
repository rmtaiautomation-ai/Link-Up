import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {parse} from 'dotenv';
import {createClient} from '@supabase/supabase-js';
// Read-only production inspection. No dispatch, activation or provider writes.
if(process.argv.length>2)throw Error('Run without arguments for read-only inspection.');
const env=parse(readFileSync('.env.local'));
const org=env.CALCOM_ORG_ID||env.DAILY_BACKEND_ORG_ID;
if(org!=='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d')throw Error('Unexpected production organization.');
const make=key=>createClient(env.NEXT_PUBLIC_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(15000)})}});
const admin=make(env.SUPABASE_SECRET_KEY),anon=make(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const report={at:new Date().toISOString(),scope:'Read-only production state and sanitized actual HTTP outcomes',checks:[]};
try{
  const [schedule,health,source,denial]=await Promise.all([
    admin.rpc('read_crm_baserow_schedule_state'),admin.rpc('read_crm_baserow_dispatch_health'),
    admin.from('crm_baserow_sources').select('id,enabled,profiles_enabled,starts_at,mapping_version,protected_client_ids').eq('org_id',org),
    anon.rpc('read_crm_baserow_dispatch_health')]);
  for(const [name,value] of [['schedule',schedule],['http_outcomes',health],['source',source]])
    report.checks.push({name,passed:!value.error,errorCode:value.error?.code??null});
  report.checks.push({name:'anonymous_monitoring_denied',passed:denial.error?.code==='42501',errorCode:denial.error?.code??null});
  if(!schedule.error)report.schedule=schedule.data;
  if(!health.error)report.httpOutcomes=health.data;
  if(!source.error)report.sources=source.data.map(s=>({id:s.id,enabled:s.enabled,profilesEnabled:s.profiles_enabled,startsAt:s.starts_at,mappingVersion:s.mapping_version,protectedClientCount:s.protected_client_ids.length}));
  for(const worker of ['baserow-enrichment','baserow-profiles']){
    const r=await fetch('https://robots-helper-two.vercel.app/api/cron/'+worker,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000)});
    report.checks.push({name:worker+'_unsigned_denied',passed:r.status===401,http:r.status});
  }
  report.latestWorkerOutcomes=['baserow-enrichment','baserow-profiles'].map(worker=>({worker,outcome:report.httpOutcomes?.find(x=>x.worker===worker)??null}));
  report.operational=report.schedule?.active===true&&report.sources?.some(s=>s.enabled&&s.profilesEnabled)&&
    report.latestWorkerOutcomes.every(x=>x.outcome?.httpStatus===200&&x.outcome?.state==='completed'&&Date.now()-Date.parse(x.outcome.dispatchedAt)<5*60000);
}catch{report.error='Production readiness check did not finish. Inspect sanitized diagnostics and retry.';}
report.passed=report.checks.length===6&&report.checks.every(c=>c.passed)&&!report.error;
mkdirSync('output/module13/phase9',{recursive:true});
writeFileSync('output/module13/phase9/latest-operations.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(!report.passed)process.exitCode=1;
