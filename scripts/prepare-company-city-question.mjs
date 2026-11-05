// Default is GET-only preparation. Apply only during the reviewed release step.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {parse} from 'dotenv';
import {createClient} from '@supabase/supabase-js';
const env=parse(fs.readFileSync('.env.local'));
const dir='test-results/module13-final-review/phase3-5',out='output/module13/final-review/phase3-5';
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fingerprint=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const keys=['id','ownerId','slug','title','lengthInMinutes','scheduleId','locations','price','currency','minimumBookingNotice','bookingRequiresAuthentication'];
async function cal(method='GET',body){const r=await fetch('https://api.cal.com/v2/event-types/7287892',{method,headers:{Authorization:'Bearer '+env.CALCOM_API_KEY,'cal-api-version':'2026-06-12',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Approved event HTTP '+r.status);return(await r.json()).data;}
function guard(e){if(e.id!==7287892||e.ownerId!==2320496||e.slug!=='the-contractor-booking-engine')throw Error('Approved event boundary differs');}
(async()=>{
 fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(out,{recursive:true});
 const before=await cal();guard(before);
 const beforeScope={settings:Object.fromEntries(keys.map(k=>[k,before[k]])),fields:before.bookingFields};
 const next=structuredClone(before.bookingFields);
 for(const slug of ['companyPhone','companyEmail']){const f=next.find(f=>f.slug===slug);if(!f||f.field!=='custom'||f.required!==false||f.hidden===true)throw Error('Existing optional company field differs');}
 next.find(f=>f.slug==='companyPhone').label='Company business phone number';
 const city=next.find(f=>f.slug==='companyCity');
 if(city&&(city.field!=='custom'||city.type!=='shortText'||city.required!==false||city.hidden===true))throw Error('Existing company-city field needs review');
 if(!city)next.push({field:'custom',type:'shortText',slug:'companyCity',label:'Company city',required:false,hidden:false});
 const mode=process.argv[2]??'--prepare';
 if(mode==='--apply-reviewed-plan'){
  const saved=JSON.parse(fs.readFileSync(dir+'/company-city-plan-private.json'));
  if(saved.beforeHash!==fingerprint(beforeScope)||!equal(saved.patch,{bookingFields:next}))throw Error('Event changed after preparation; prepare and review a fresh plan.');
  const db=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false}});
  const source=await db.from('crm_baserow_sources').select('id,matching_policy,database_id,company_table_id').eq('id','7751bfc4-08b0-4516-b0cd-a72729b77215').eq('org_id','8ec2d578-6aa6-4b2f-8525-d8fa80703d6d').single();
  if(source.error||source.data?.matching_policy!=='company-name-phone-city-v1'||source.data.database_id!==263||source.data.company_table_id!==847)throw Error('Compatible migration, release and reviewed policy activation are required before changing the form.');
  await cal('PATCH',saved.patch);const after=await cal();guard(after);
  if(!keys.every(k=>equal(before[k],after[k])))throw Error('Event settings differ after patch; inspect the saved backup.');
  for(const field of next){const actual=after.bookingFields.find(f=>f.slug===field.slug);if(!actual||!Object.entries(field).every(([k,v])=>equal(actual[k],v)))throw Error('Booking-field verification differs.');}
  fs.writeFileSync(out+'/company-city-form-result.json',JSON.stringify({at:new Date().toISOString(),eventId:after.id,applied:true,optionalCity:true,phoneAndEmailOptional:true,eventSettingsPreserved:true,otherFieldsPreserved:true},null,2)+'\n');
  console.log('Optional Company City and business-phone label applied to the approved event only.');return;
 }
 if(mode!=='--prepare')throw Error('Use --prepare or --apply-reviewed-plan');
 fs.writeFileSync(dir+'/company-city-plan-private.json',JSON.stringify({at:new Date().toISOString(),beforeHash:fingerprint(beforeScope),beforeScope,patch:{bookingFields:next}},null,2)+'\n');
 fs.writeFileSync(out+'/company-city-form-plan.json',JSON.stringify({at:new Date().toISOString(),eventId:before.id,slug:before.slug,mode:'prepared_not_applied',changes:[{slug:'companyCity',label:'Company city',required:false,operation:city?'preserve_existing':'add'},{slug:'companyPhone',label:'Company business phone number',required:false,operation:'clarify_label'}],emailRemainsOptional:true,otherFieldsPreserved:true,eventSettingsPreserved:true,vendorMutations:0},null,2)+'\n');
 console.log('Reviewed form change prepared; no Cal.com configuration changed.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
