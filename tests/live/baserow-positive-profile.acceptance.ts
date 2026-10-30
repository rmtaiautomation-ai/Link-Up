import {writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {parse} from 'dotenv';
import {expect,test} from 'vitest';
import {BaserowClient} from '@/lib/baserow/client';
import {buildCompanyProfile} from '@/lib/baserow/profile';
import {readOfficialCompanyWebsite} from '@/lib/baserow/profile-web';

test('positive real-source company profile uses guarded official pages and verbatim supported business sentences',async()=>{
 if(process.env.BASEROW_READ_ONLY_PROBE!=='true')throw Error('Explicit read-only probe flag required');
 const env=parse(readFileSync('.env.local')),preview=parse(readFileSync('test-results/module13-phase8/MODULE13_PREVIEW_ONLY.env'));
 const client=new BaserowClient({orgId:preview.BASEROW_ORG_ID!,origin:preview.BASEROW_API_BASE_URL!,databaseId:263,tableId:847,token:env.BASEROW_API_TOKEN!});
 const report:{observedAt:string;baserowWrites:number;paidCalls:number;attempts:unknown[];positive?:unknown}={observedAt:new Date().toISOString(),baserowWrites:0,paidCalls:0,attempts:[]};mkdirSync('output/module13/phase8-gaps',{recursive:true});
 for(const id of [195,190,193,258]){
  try{
   const row=await client.companyById(preview.BASEROW_ORG_ID!,id);
   if(!row.website)throw Error('No reviewed website');
   const website=await readOfficialCompanyWebsite(row.website);
   const profile=await buildCompanyProfile({name:row.name,rowId:id,preparedSummary:row.preparedSummary,aboutText:null,website:row.website},async()=>website);
   for(const sentence of new Intl.Segmenter('en',{granularity:'sentence'}).segment(profile.summary))expect(profile.extracts.some(p=>p.text.includes(sentence.segment.trim()))).toBe(true);
   expect(profile.summary.length).toBeGreaterThanOrEqual(120);expect(profile.sourceUrls.length).toBeGreaterThan(0);
   report.positive={rowId:id,name:row.name,website:row.website,profile,sourcePages:website.pages.map(p=>({url:p.url,characters:p.text.length})),allSummarySentencesSupported:true,onlyReadOperations:true};break;
  }catch(e){report.attempts.push({rowId:id,code:e&&typeof e==='object'&&'code'in e?e.code:e instanceof Error?e.name:'unknown'});}
 }
 writeFileSync('output/module13/phase8-gaps/positive-profile-source.json',JSON.stringify(report,null,2)+'\n');expect(report.positive,'No eligible accessible source found; restriction must remain pending').toBeTruthy();
},120000);
