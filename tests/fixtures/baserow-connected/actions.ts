// Browser-only bridge to real server actions in the isolated test process.
// The production application never imports or exposes these QA routes.
import type { CompanyCandidatePreview, CompanyRefreshData, CompanyResearchView, ResearchResult } from "@/lib/baserow/display";
import type { CompanyField } from "@/lib/baserow/model";
async function call<T>(name:string,args:unknown[]):Promise<ResearchResult<T>>{
  const response=await fetch("/qa/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,args})});
  if(!response.ok)return {ok:false,error:"Isolated action request failed."};return response.json();
}
export const findBaserowCompany=(client:string,query:string,revision:number)=>call<{candidates:CompanyCandidatePreview[];total:number}>("find",[client,query,revision]);
export const importBaserowCompany=(client:string,kind:"select"|"refresh",row:number|null,revision:number,replace=false)=>call<null>("import",[client,kind,row,revision,replace]);
export const saveCompanyCorrection=(client:string,field:CompanyField,value:string|null,clear:boolean,revision:number)=>call<null>("correct",[client,field,value,clear,revision]);
export const refreshCompanyProfile=(client:string,revision:number)=>call<null>("profile",[client,revision]);
export const refreshCompanyResearch=(client:string,revision:number,options:unknown={})=>call<CompanyRefreshData>("refresh",[client,revision,options]);
export async function getCompanyResearch():Promise<CompanyResearchView|null>{const response=await fetch("/qa/view");return response.ok?response.json():null;}
