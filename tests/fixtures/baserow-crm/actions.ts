// Only the dedicated Vite fixture aliases this module; never production.
import type {CompanyResearchView} from '@/lib/baserow/display';
const calls:{kind:string;args:unknown[]}[]=[];
Object.assign(window,{fixtureCalls:calls});
let view:CompanyResearchView;
export function configureFixture(value:CompanyResearchView){view=structuredClone(value);}
const pause=()=>new Promise(resolve=>setTimeout(resolve,350));
export async function refreshCompanyResearch(client:string,revision:number,options:{search?:string;tableId?:number;rowId?:number;confirmReplace?:boolean}={}){
 calls.push({kind:'refresh',args:[client,revision,options]});await pause();
 if(options.search&&!options.rowId)return {ok:true,data:{state:'review_required',view:structuredClone(view),message:'Select the correct company, then click Refresh.',total:2,
  candidates:new URLSearchParams(location.search).has('staging')?[{tableId:847,sourceName:'RHIE_Companies',rowId:54,name:'Example Plumbing LLC',phone:'+12125550123',country:'US'},{tableId:841,sourceName:'Solar Leads Master',rowId:54,name:'Lead Only Company',phone:null,country:null}]:[{rowId:54,name:'Example Plumbing LLC',phone:'+12125550123',city:'Austin',region:'TX',country:'US'},{rowId:55,name:'Example Plumbing LLC',phone:'+12125550999',city:'Dallas',region:'TX',country:'US'}]}};
 if(options.rowId&&(options.rowId!==view.rowId||(options.tableId??847)!==(view.tableId??847))&&!options.confirmReplace)return {ok:false,error:'Confirm replacement.'};
 view={...view,tableId:options.tableId??view.tableId,sourceName:options.tableId===841?'Solar Leads Master':view.sourceName,rowId:options.rowId??view.rowId,revision:view.revision+1,profileStatus:'pending',profileError:null,bookingReviewRequired:false};
 if(options.tableId===841){const imported={...view.imported,company_name:'Lead Only Company',company_phone:null,owner_first_name:null,owner_last_name:null,city:null,region:null,country:null,profile_summary:null};view={...view,matchStatus:'linked',sourcePhone:'+12025550123',imported,fields:{...imported,...view.overrides},profileSourceUrls:[],profileSourceKind:undefined,profileRetrievedAt:null};}
 return {ok:true,data:{state:'pending',view:structuredClone(view),message:'Company details updated. Updating company profile…'}};
}
export async function getCompanyResearch(){calls.push({kind:'status',args:[]});await pause();view={...view,profileStatus:'current',...(view.tableId===841?{fields:{...view.fields,profile_summary:'Lead Only Company provides example services. This is synthetic text used only for the local browser fixture.'}}:{})};return structuredClone(view);}
export async function saveCompanyCorrection(...args:unknown[]){calls.push({kind:'correct',args});await pause();return {ok:true,data:null};}
