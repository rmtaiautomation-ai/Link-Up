import { randomUUID } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { BaserowClient, baserowConfigFromEnvironment, reviewedBaserowSchemaHash, type BaserowConfig } from "@/lib/baserow/client";
import { REVIEWED_BASEROW_ORIGIN, TABLE_CONTRACTS, type BaserowTable } from "@/lib/baserow/schema";
import { matchBaserowCompany } from "@/lib/baserow/matching";
const org="a0000000-0000-4000-8000-000000000001",foreign="a0000000-0000-4000-8000-000000000002";
type Row=Record<string,unknown>&{id:number};
function row(kind:BaserowTable,id=1,changes:Record<string,unknown>={}):Row {
  return {id,...Object.fromEntries(TABLE_CONTRACTS[kind].fields.map(field=>[`field_${field[0]}`,field[2]==="link_row"?[]:field[2]==="boolean"?false:null])),
    ...(kind==="companies"?{field_8153:id===1?"ABC Plumbing Inc":"Company "+id,field_8163:"+12025550123",field_8238:{id:1,value:"US"}}:{}),...changes};
}
function fixture(options:{rows?:Row[];orgId?:string;token?:string;now?:()=>number;mutateSchema?:(values:Record<string,unknown>[])=>unknown;
  mutatePage?:(body:{count:number;next:string|null;results:Row[]},page:number)=>unknown;tableRows?:Partial<Record<BaserowTable,Row[]>>}={}) {
  const config:BaserowConfig={orgId:options.orgId??org,origin:REVIEWED_BASEROW_ORIGIN,databaseId:263,tableId:847,token:options.token??`qa-token-${randomUUID()}`};
  const calls:{url:string;method:string;authorization:string|null}[]=[];
  const fetcher=vi.fn<typeof fetch>(async(input,init)=>{
    const url=new URL(String(input));calls.push({url:url.toString(),method:init?.method??"GET",authorization:new Headers(init?.headers).get("authorization")});
    expect(url.origin).toBe(REVIEWED_BASEROW_ORIGIN);expect(init?.method).toBe("GET");expect(init?.redirect).toBe("error");expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const tableId=Number(url.pathname.match(/\/table\/(\d+)\//)?.[1]);
    const kind=(Object.keys(TABLE_CONTRACTS) as BaserowTable[]).find(key=>TABLE_CONTRACTS[key].tableId===tableId)!;
    const table=TABLE_CONTRACTS[kind];if(!table)return Response.json({error:"unknown"},{status:404});
    if(url.pathname.includes("/fields/")){
      const fields=table.fields.map(field=>({id:field[0],name:field[1],type:field[2],...(field.length>3?{link_row_table_id:field[3]}:{})}));
      return Response.json(options.mutateSchema?options.mutateSchema(fields):fields);
    }
    const sourceRows=options.tableRows?.[kind]??options.rows??[row(kind)];
    const linkFilters=[...url.searchParams].filter(([key])=>/^filter__field_\d+__link_row_has$/.test(key));
    const rows=linkFilters.length?sourceRows.filter(row=>linkFilters.some(([key,value])=>
      (row[key.replace('filter__','').replace('__link_row_has','')] as {id:number}[]|undefined)?.some(link=>link.id===Number(value)))):sourceRows;
    const requestedId=url.pathname.match(/\/table\/\d+\/(\d+)\//)?.[1];
    const project=(value:Row)=>{const ids=url.searchParams.get("include")?.split(",")??Object.keys(value);return{id:value.id,...Object.fromEntries(ids.filter(id=>id in value).map(id=>[id,value[id]]))};};
    if(requestedId){const value=rows.find(row=>row.id===Number(requestedId));return value?Response.json(project(value)):Response.json({error:"not found"},{status:404});}
    const page=Number(url.searchParams.get("page"));const body={count:rows.length,next:page*200<rows.length?`${REVIEWED_BASEROW_ORIGIN}/api/database/rows/table/${tableId}/?page=${page+1}`:null,results:rows.slice((page-1)*200,page*200).map(project) as Row[]};
    return Response.json(options.mutatePage?options.mutatePage(body,page):body);
  });
  return{config,calls,fetcher,client:new BaserowClient(config,{fetch:fetcher,now:options.now})};
}
afterEach(()=>vi.unstubAllEnvs());
test("complete projection includes later-page duplicates rather than treating the first page as unique",async()=>{
  const rows=Array.from({length:201},(_,i)=>row("companies",i+1));rows[200]=row("companies",201,{field_8153:"ABC Plumbing, Inc."});
  const f=fixture({rows,now:()=>1000});const snapshot=await f.client.companySnapshot(org);
  expect(snapshot.sourceCount).toBe(201);expect(f.calls.filter(c=>c.url.includes("/rows/")).length).toBe(2);
  expect(matchBaserowCompany({companyName:"ABC Plumbing Inc"},snapshot,f.client.scope,1000)).toMatchObject({status:"review_required",candidateIds:[1,201]});
  expect(f.calls.every(c=>c.authorization===`Token ${f.config.token}`&&c.method==="GET")).toBe(true);
  expect(snapshot.companyEmailSourceAvailable).toBe(false);
});
test("mixed research email is neither projected into the identity cache nor used for matching",async()=>{
  const f=fixture({rows:[row("companies",1,{field_8162:"one@example.com"}),row("companies",2,{field_8153:"ABC Plumbing Inc",field_8162:"two@example.com"})],now:()=>1000});
  const snapshot=await f.client.companySnapshot(org);
  expect(snapshot.candidates.every(c=>c.companyEmails.length===0)).toBe(true);
  expect(f.calls.filter(c=>c.url.includes("/rows/")).every(c=>!new URL(c.url).searchParams.get("include")?.includes("field_8162"))).toBe(true);
  expect(matchBaserowCompany({companyName:"ABC Plumbing Inc",companyEmail:"one@example.com"},snapshot,f.client.scope,1001)).toMatchObject({status:"review_required",reason:"company_email_source_unavailable"});
});
test.each(["changed_count","missing_next","short_page","duplicate_id","row_cap"])("incomplete pagination %s fails without publishing a snapshot",async mode=>{
  const rows=Array.from({length:201},(_,i)=>row("companies",i+1));
  const f=fixture({rows,mutatePage:(b,page)=>mode==="changed_count"&&page===2?{...b,count:202}:mode==="missing_next"?{...b,next:null}:mode==="short_page"?{...b,results:b.results.slice(0,1)}:mode==="duplicate_id"&&page===2?{...b,results:[row("companies",1)]}:mode==="row_cap"?{...b,count:5001}:b});
  await expect(f.client.companySnapshot(org)).rejects.toMatchObject({code:"incomplete"});
});
test("provider next links are never followed or given the source token",async()=>{
  const f=fixture({rows:Array.from({length:201},(_,i)=>row("companies",i+1)),mutatePage:b=>({...b,next:b.next?"https://untrusted.example/steal":null})});
  expect((await f.client.companySnapshot(org)).sourceCount).toBe(201);
  expect(f.calls.every(call=>new URL(call.url).origin===REVIEWED_BASEROW_ORIGIN)).toBe(true);
});
test.each(["missing","renamed","type","link_target","duplicate"])("mapped schema drift %s refuses data reads",async mode=>{
  const f=fixture({mutateSchema:fields=>mode==="missing"?fields.slice(1):mode==="duplicate"?[...fields,fields[0]]:fields.map((field,i)=>i===0&&mode==="renamed"?{...field,name:"Renamed"}:i===0&&mode==="type"?{...field,type:"number"}:field.id===8259&&mode==="link_target"?{...field,link_row_table_id:999}:field)});
  await expect(f.client.companySnapshot(org)).rejects.toMatchObject({code:"schema_changed"});
  expect(f.calls.every(c=>c.url.includes("/fields/"))).toBe(true);
});
test("unmapped additional fields are ignored rather than imported or causing an unnecessary failure",async()=>{
  const f=fixture({mutateSchema:fields=>[...fields,{id:99999,name:"Unmapped",type:"text"}]});expect((await f.client.companySnapshot(org)).sourceCount).toBe(1);
});
test.each([{field_8153:""},{field_8153:17},{field_8233:null},{field_8238:"US"},{field_8163:123}])("invalid identity field shape %j fails closed",async change=>{
  await expect(fixture({rows:[row("companies",1,change)]}).client.companySnapshot(org)).rejects.toMatchObject({code:"invalid_response"});
});
test("source cache is single-flight, immutable, expires after a minute and never serves stale data after an error",async()=>{
  let now=1000;const f=fixture({now:()=>now});
  const results=await Promise.all([f.client.companySnapshot(org),f.client.companySnapshot(org)]);
  expect(results[0]).toBe(results[1]);expect(f.calls).toHaveLength(2);expect(Object.isFrozen(results[0]?.candidates)).toBe(true);
  await f.client.companySnapshot(org);expect(f.calls).toHaveLength(2);
  now=61001;f.fetcher.mockRejectedValueOnce(new Error("sensitive network details"));
  await expect(f.client.companySnapshot(org)).rejects.toMatchObject({code:"unavailable"});
});
test("cache is tenant- and credential-scoped",async()=>{
  const token=`qa-token-${randomUUID()}`;const a=fixture({token,now:()=>1000});const b=fixture({token,orgId:foreign,now:()=>1000});
  await a.client.companySnapshot(org);await b.client.companySnapshot(foreign);expect(b.calls).toHaveLength(2);
  const rotated=fixture({now:()=>1000});await rotated.client.companySnapshot(org);expect(rotated.calls).toHaveLength(2);
  await expect(a.client.companySnapshot(foreign)).rejects.toMatchObject({code:"scope_mismatch"});
});
test("linked refresh uses exact row ID, preserves renamed identity and missing rows never cause a name search",async()=>{
  const f=fixture({rows:[row("companies",5,{field_8153:"Renamed business",field_8162:"mixed@example.com"})]});
  expect(await f.client.companyById(org,5)).toMatchObject({id:5,name:"Renamed business",researchEmail:"mixed@example.com"});
  await expect(f.client.companyById(org,99)).rejects.toMatchObject({code:"source_missing"});
  expect(f.calls.filter(c=>c.url.includes("/rows/")).every(c=>/\/table\/847\/\d+\//.test(new URL(c.url).pathname))).toBe(true);
});
test("linked data includes only explicitly associated rows and excludes raw/unmapped fields",async()=>{
  const f=fixture({tableRows:{contacts:[row("contacts",1,{field_8258:[{id:5}],field_8252:"research@example.com",field_8272:"unmapped generated email"}),row("contacts",2,{field_8258:[]})]}});
  const data=await f.client.relatedRows(org,"contacts",5);expect(data.map(row=>row.id)).toEqual([1]);
  expect(JSON.stringify(data)).not.toContain("unmapped generated");
  expect(f.calls.some(call=>new URL(call.url).searchParams.get("filter__field_8258__link_row_has")==="5")).toBe(true);
});
test("conflicting outreach company links require review",async()=>{
  const f=fixture({tableRows:{outreach:[row("outreach",1,{field_8220:[{id:5}],field_8245:[{id:6}]})]}});
  await expect(f.client.relatedRows(org,"outreach",5)).rejects.toMatchObject({code:"source_conflict"});
});
test.each([[401,"auth"],[403,"auth"],[404,"source_missing"],[429,"rate_limit"],[503,"unavailable"],[302,"unavailable"]] as const)("HTTP %s is sanitized as %s",async(status,code)=>{
  const f=fixture();f.fetcher.mockResolvedValueOnce(Response.json({secret:f.config.token},{status,headers:{"retry-after":"7200"}}));
  let caught;try{await f.client.companySnapshot(org);}catch(error){caught=error;}
  expect(caught).toMatchObject({code,...(status===429?{retryAfterSeconds:3600}:{})});expect(String(caught)).not.toContain(f.config.token);
  expect(JSON.stringify(f.client)).not.toContain(f.config.token);
});
test("network timeouts are classified without exposing underlying errors",async()=>{
  const f=fixture();f.fetcher.mockRejectedValueOnce(new DOMException("private network detail","TimeoutError"));await expect(f.client.companySnapshot(org)).rejects.toMatchObject({code:"timeout"});
});
test("oversized/non-JSON/invalid JSON responses are refused",async()=>{
  for(const response of [new Response("html",{headers:{"content-type":"text/html"}}),new Response("{",{headers:{"content-type":"application/json"}}),new Response("{}",{headers:{"content-type":"application/json","content-length":"3000000"}})]){
    const f=fixture();f.fetcher.mockResolvedValueOnce(response);await expect(f.client.companySnapshot(org)).rejects.toMatchObject({code:"invalid_response"});
  }
});
test("invalid configuration or scope sends no credential to an unreviewed host/table",async()=>{
  const f=fixture();for(const changes of [{origin:"http://source.example"},{origin:REVIEWED_BASEROW_ORIGIN+"/path"},{origin:"https://user:pass@source.example"},{origin:"https://other.example"},{tableId:843},{databaseId:999},{token:"bad\nheader"}])expect(()=>new BaserowClient({...f.config,...changes},{fetch:f.fetcher})).toThrow();
  await expect(f.client.companyById(foreign,1)).rejects.toMatchObject({code:"scope_mismatch"});await expect(f.client.companyById(org,-1)).rejects.toMatchObject({code:"configuration"});expect(f.calls).toHaveLength(0);
});
test("environment config requires explicit source/organization values and never guesses from a booking email",()=>{
  const token=`qa-token-${randomUUID()}`;vi.stubEnv("BASEROW_API_BASE_URL",REVIEWED_BASEROW_ORIGIN);vi.stubEnv("BASEROW_DATABASE_ID","263");vi.stubEnv("BASEROW_TABLE_ID","847");vi.stubEnv("BASEROW_ORG_ID",org);vi.stubEnv("BASEROW_API_TOKEN",token);
  expect(baserowConfigFromEnvironment(org)).toMatchObject({orgId:org,databaseId:263,tableId:847});expect(()=>baserowConfigFromEnvironment(foreign)).toThrow();vi.stubEnv("BASEROW_TABLE_ID","");expect(()=>baserowConfigFromEnvironment(org)).toThrow();
});
test("concurrent source reads across clients share the two-request origin limit",async()=>{
  const f=fixture();let active=0,maximum=0;
  const transport:typeof fetch=async(input,init)=>{active++;maximum=Math.max(maximum,active);try{await new Promise(resolve=>setTimeout(resolve,5));return await f.fetcher(input,init);}finally{active--;}};
  const clients=Array.from({length:6},()=>new BaserowClient({...f.config,token:`qa-token-${randomUUID()}`},{fetch:transport}));
  await Promise.all(clients.map(client=>client.companyById(org,1)));expect(maximum).toBe(2);expect(active).toBe(0);
});
test("reviewed mapping has a deterministic fingerprint for future source binding checks",()=>{
  expect(reviewedBaserowSchemaHash()).toMatch(/^[a-f0-9]{64}$/);expect(reviewedBaserowSchemaHash()).toBe(reviewedBaserowSchemaHash());
});
test("a provider ignoring company-link filters cannot return another company's research",async()=>{
  const f=fixture({tableRows:{contacts:[row("contacts",1,{field_8258:[{id:5}]})]},mutatePage:body=>({...body,count:1,next:null,results:[row("contacts",2,{field_8258:[{id:6}]})]})});
  await expect(f.client.relatedRows(org,"contacts",5)).rejects.toMatchObject({code:"invalid_response"});
});
