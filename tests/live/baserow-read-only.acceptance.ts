import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { BaserowClient, reviewedBaserowSchemaHash } from "@/lib/baserow/client";
import { BASEROW_COMPANY_TABLE_ID, BASEROW_DATABASE_ID, REVIEWED_BASEROW_ORIGIN } from "@/lib/baserow/schema";
import { matchBaserowCompany, normalizeCompanyName } from "@/lib/baserow/matching";

// Explicit read-only probe, deliberately outside default *.test.ts collection.
// No Supabase writes, Cal.com requests, webhooks, mail, media or Baserow mutations.
test("actual reviewed Baserow adapter reads and matching preserve manual review",async()=>{
  if(process.env.BASEROW_READ_ONLY_PROBE!=="true")throw Error("Explicit read-only probe flag required");
  const orgId=process.env.CALCOM_ORG_ID;
  const token=process.env.BASEROW_API_TOKEN;
  if(!orgId||!token)throw Error("Existing organization and read token required");
  const requests:{path:string;method:string;httpStatus:number}[]=[];
  const transport:typeof fetch=async(input,init)=>{
    const url=new URL(String(input));
    if(url.origin!==REVIEWED_BASEROW_ORIGIN||init?.method!=="GET"||!/^\/api\/database\/(fields|rows)\/table\//.test(url.pathname))throw Error("Read-only source scope refused");
    const response=await fetch(input,init);requests.push({path:url.pathname,method:"GET",httpStatus:response.status});return response;
  };
  const report:Record<string,unknown>={startedAt:new Date().toISOString(),scope:"Explicit actual read-only adapter check; no integration activation",requests,mutations:0};
  try{
    // The reviewed discovery values are supplied in this probe process only;
    // missing runtime env values are not added to .env.local or production.
    const client=new BaserowClient({orgId,token,origin:REVIEWED_BASEROW_ORIGIN,databaseId:BASEROW_DATABASE_ID,tableId:BASEROW_COMPANY_TABLE_ID},{fetch:transport});
    const snapshot=await client.companySnapshot(orgId);expect(snapshot.complete).toBe(true);expect(snapshot.sourceCount).toBeGreaterThan(0);
    const groups=new Map<string,number[]>();for(const row of snapshot.candidates){const key=normalizeCompanyName(row.name);groups.set(key,[...(groups.get(key)||[]),row.id]);}
    const duplicates=[...groups].filter(([,ids])=>ids.length>1);
    report.companyCount=snapshot.sourceCount;report.duplicateGroups=duplicates.map(([,ids])=>({rowIds:ids}));
    report.mappingHash=reviewedBaserowSchemaHash();report.mixedEmailExcluded=snapshot.companyEmailSourceAvailable===false;
    report.duplicateOutcomes=duplicates.map(([name,ids])=>{const outcome=matchBaserowCompany({companyName:name},snapshot,client.scope);expect(outcome.status).toBe("review_required");return{rowIds:ids,status:outcome.status};});
    const first=snapshot.candidates[0]!;
    const canonical=await client.companyById(orgId,first.id);expect(canonical.id).toBe(first.id);
    report.exactRowRead={rowId:canonical.id,nameMatchesSnapshot:normalizeCompanyName(canonical.name)===normalizeCompanyName(first.name)};
    const related:{kind:string;count:number}[]=[];
    for(const kind of ["contacts","outreach","activities"] as const){const rows=await client.relatedRows(orgId,kind,first.id);expect(rows.every(row=>row.companyRowIds.includes(first.id))).toBe(true);related.push({kind,count:rows.length});}
    report.relatedForExactCompany=related;report.passed=true;
  }catch(error){report.passed=false;report.errorCode=error&&typeof error==="object"&&"code"in error?error.code:"probe_failed";throw error;}
  finally{report.finishedAt=new Date().toISOString();writeFileSync("output/module13/phase3/live-read-only-results.json",JSON.stringify(report,null,2)+"\n");}
},60000);

test("positive source links use exact company IDs with the real filtered API",async()=>{
  if(process.env.BASEROW_READ_ONLY_PROBE!=="true")throw Error("Explicit read-only probe flag required");
  const orgId=process.env.CALCOM_ORG_ID,token=process.env.BASEROW_API_TOKEN;
  if(!orgId||!token)throw Error("Existing organization and read token required");
  const requests:{path:string;httpStatus:number;method:string}[]=[];
  const transport:typeof fetch=async(input,init)=>{
    const url=new URL(String(input));if(url.origin!==REVIEWED_BASEROW_ORIGIN||init?.method!=="GET")throw Error("Read-only source scope refused");
    const response=await fetch(input,init);requests.push({path:url.pathname,method:"GET",httpStatus:response.status});return response;
  };
  const report:Record<string,unknown>={startedAt:new Date().toISOString(),scope:"Positive company/contact/outreach links already observed in Phase 1; no fixtures created or changed",companyRowId:258,requests,mutations:0};
  try{
    const client=new BaserowClient({orgId,token,origin:REVIEWED_BASEROW_ORIGIN,databaseId:BASEROW_DATABASE_ID,tableId:BASEROW_COMPANY_TABLE_ID},{fetch:transport});
    const company=await client.companyById(orgId,258);
    const contacts=await client.relatedRows(orgId,"contacts",258),outreach=await client.relatedRows(orgId,"outreach",258);
    expect(company.contactIds.length).toBeGreaterThan(0);expect(company.outreachIds.length).toBeGreaterThan(0);
    expect(company.contactIds.every(id=>contacts.some(row=>row.id===id))).toBe(true);
    expect(company.outreachIds.every(id=>outreach.some(row=>row.id===id))).toBe(true);
    expect([...contacts,...outreach].every(row=>row.companyRowIds.includes(258))).toBe(true);
    report.contactRowIds=contacts.map(row=>row.id);report.outreachRowIds=outreach.map(row=>row.id);report.passed=true;
  }catch(error){report.passed=false;report.errorCode=error&&typeof error==="object"&&"code"in error?error.code:"probe_failed";throw error;}
  finally{report.finishedAt=new Date().toISOString();writeFileSync("output/module13/phase3/live-positive-links.json",JSON.stringify(report,null,2)+"\n");}
},60000);
