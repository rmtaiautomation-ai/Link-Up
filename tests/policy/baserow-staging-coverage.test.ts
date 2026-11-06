import {afterEach,expect,test,vi} from "vitest";
import {matchStagingCompany,STAGING_PROSPECT_TABLES,type StagingCandidate,type StagingSnapshot} from "@/lib/baserow/staging";
import {StagingBaserowClient} from "@/lib/baserow/staging-client";
import {TABLE_CONTRACTS,REVIEWED_BASEROW_ORIGIN} from "@/lib/baserow/schema";
import {LEAD_FIELDS} from "@/lib/baserow/staging";
const scope={orgId:"a0000000-0000-4000-8000-000000000001",origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,mappingVersion:1};
const candidate=(tableId:StagingCandidate["tableId"],id=1):StagingCandidate=>({tableId,id,name:"Example Company",phones:["+12025550123"],companyEmails:[],country:"US",city:"Austin",region:"TX",phoneVerified:tableId===847,archived:false});
const snap=(rows:StagingCandidate[]):StagingSnapshot=>({scope,coverageVersion:2,tables:STAGING_PROSPECT_TABLES,observedAt:1000,expiresAt:61000,complete:true,sourceCount:rows.length,candidates:rows,companyEmailSourceAvailable:false});
const input={companyName:"Example Company",companyPhone:"+12025550123",companyCountry:"US"};
afterEach(()=>vi.restoreAllMocks());
test("same row ID in different tables remains two candidates",()=>{const r=matchStagingCompany(input,snap([candidate(847),candidate(841)]),1001);expect(r).toMatchObject({status:"review_required",candidates:[{tableId:847,rowId:1},{tableId:841,rowId:1}]});});
test.each([841] as const)("%i-only company is discoverable but unverified lead phone cannot authorize auto-match",t=>{expect(matchStagingCompany(input,snap([candidate(t)]),1001)).toMatchObject({status:"review_required",reason:"unverified_company_phone",candidates:[{tableId:t,rowId:1}]});});
test("a proven company business number still matches under current policy",()=>{expect(matchStagingCompany(input,snap([candidate(847)]),1001)).toEqual({status:"linked",method:"company_phone",ref:{tableId:847,rowId:1}});});
test.each(["missing","duplicate","unknown","partial","stale","reused-reference"])("%s snapshot cannot hide another source",mode=>{const s=snap([candidate(847)]);if(mode==="missing")s.tables=[847];if(mode==="duplicate")s.tables=[847,841,842,842];if(mode==="unknown")s.tables=[847,841,842,999 as 845];if(mode==="partial")s.complete=false;if(mode==="stale")s.expiresAt=1001;if(mode==="reused-reference"){s.candidates=[candidate(847),candidate(847)];s.sourceCount=2;}expect(matchStagingCompany(input,s,1001).status).toBe("pending");});
test("complete all-table no match remains a no-match",()=>expect(matchStagingCompany(input,snap([]),1001)).toEqual({status:"not_matched",candidates:[]}));
test("email cannot override conflicting or unknown business-phone evidence",()=>expect(matchStagingCompany({...input,companyEmail:"same@example.test"},snap([{...candidate(841),companyEmails:["same@example.test"]}]),1001).status).toBe("review_required"));
function transport(change:(url:URL,body:unknown)=>unknown=(_,b)=>b){
 const calls:string[]=[];
 const fetcher=vi.fn(async(u:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(u));calls.push(url.href);expect(url.origin).toBe(REVIEWED_BASEROW_ORIGIN);expect(init?.method).toBe("GET");expect(init?.redirect).toBe("error");
  let body:unknown;
  if(url.pathname.includes('all-tables'))body=STAGING_PROSPECT_TABLES.map(id=>({id,database_id:263}));
  else{const t=Number(url.pathname.match(/table\/(\d+)/)?.[1]);
   if(url.pathname.includes('/fields/'))body=t===847?TABLE_CONTRACTS.companies.fields.map(([id,name,type,...rest])=>({id,name,type,link_row_table_id:rest[0]})):Object.entries(LEAD_FIELDS[t as 841]).map(([key,id])=>({id,name:({name:'Field 1',first:'first_name',last:'last_name',title:'job_title',email:'email',phone:'phone',website:'website',category:'category',locationHint:'city_tab',videoQueueRow:'video_queue_row_id'} as Record<string,string>)[key],type:'text'}));
   else if(t===847)body={count:0,next:null,results:[]};
   else{const f=LEAD_FIELDS[t as 841];const r={id:1,...Object.fromEntries(Object.values(f).map(id=>['field_'+id,null])),['field_'+f.name]:t===841?'Lead Only Company':'',['field_'+f.website]:'https://example.test',['field_'+f.first]:'Research contact',['field_'+f.phone]:'+12025550123'};
    body=/\/table\/\d+\/\d+\/$/.test(url.pathname)?r:{count:1,next:null,results:[r]};}
  }
  return new Response(JSON.stringify(change(url,body)),{headers:{'content-type':'application/json'}});
 });return {fetcher,calls};
}
let seq=0;const cfg=()=>({...scope,token:'local-staging-token-'+(++seq)});
test("actual adapter gathers all sources, skips blank placeholders and retains table identity",async()=>{const {fetcher,calls}=transport(),c=new StagingBaserowClient(cfg(),{fetch:fetcher});const s=await c.snapshot(scope.orgId);expect(s.candidates).toMatchObject([{tableId:841,id:1,name:'Lead Only Company',phoneVerified:false,phones:[],city:null}]);expect(s.tables).toEqual(STAGING_PROSPECT_TABLES);expect(calls.filter(p=>p.includes('/rows/'))).toHaveLength(2);});
test("selected lead imports contact fields separately and does not invent owner, city or business phone",async()=>{const {fetcher}=transport(),c=new StagingBaserowClient(cfg(),{fetch:fetcher});const r=await c.byRef(scope.orgId,{tableId:841,rowId:1});expect(r).toMatchObject({sourceTableId:841,phone:null,city:null,ownerFirstName:null,sourceContact:{firstName:'Research contact',phone:'+12025550123'}});});
test("a denied required table invalidates a search rather than returning a false positive",async()=>{const {fetcher}=transport(),base=fetcher;const c=new StagingBaserowClient(cfg(),{fetch:async(u,i)=>String(u).includes('table/841/')?new Response('',{status:403}):base(u,i)});await expect(c.snapshot(scope.orgId)).rejects.toHaveProperty('code','auth');});
test("table moved outside database 263 blocks source access",async()=>{const {fetcher,calls}=transport((u,b)=>u.pathname.includes('all-tables')?(b as {id:number;database_id:number}[]).map(t=>({...t,database_id:t.id===841?264:263})):b);await expect(new StagingBaserowClient(cfg(),{fetch:fetcher}).snapshot(scope.orgId)).rejects.toHaveProperty('code','scope_mismatch');expect(calls).toHaveLength(1);});
test("schema drift cannot silently map a personal phone as a business field",async()=>{const {fetcher}=transport((u,b)=>u.pathname.includes('/fields/table/841')?(b as {id:number;name:string}[]).map(f=>({...f,name:f.id===8038?'mobile':f.name})):b);await expect(new StagingBaserowClient(cfg(),{fetch:fetcher}).snapshot(scope.orgId)).rejects.toHaveProperty('code','schema_changed');});
test("a missing pagination page does not count as a complete source",async()=>{const {fetcher}=transport((u,b)=>u.pathname.includes('/rows/table/841/')?{count:201,next:'https://untrusted.test',results:[]}:b);await expect(new StagingBaserowClient(cfg(),{fetch:fetcher}).snapshot(scope.orgId)).rejects.toHaveProperty('code','incomplete');});
test("foreign org and unsupported references are rejected without a network request",async()=>{const {fetcher}=transport(),c=new StagingBaserowClient(cfg(),{fetch:fetcher});await expect(c.snapshot('foreign')).rejects.toHaveProperty('code','scope_mismatch');await expect(c.byRef(scope.orgId,{tableId:999 as 841,rowId:1})).rejects.toHaveProperty('code','scope_mismatch');expect(fetcher).not.toHaveBeenCalled();});
test("complete cache is credential scoped and deduplicates simultaneous lookups",async()=>{const {fetcher}=transport(),c=new StagingBaserowClient(cfg(),{fetch:fetcher});const [a,b]=await Promise.all([c.snapshot(scope.orgId),c.snapshot(scope.orgId)]);expect(a).toBe(b);const n=fetcher.mock.calls.length;await c.snapshot(scope.orgId);expect(fetcher).toHaveBeenCalledTimes(n);const other=new StagingBaserowClient(cfg(),{fetch:fetcher});await other.snapshot(scope.orgId);expect(fetcher.mock.calls.length).toBeGreaterThan(n);});
