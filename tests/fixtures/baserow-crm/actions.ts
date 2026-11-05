// Only the dedicated Vite fixture aliases this module; never production.
import type {CompanyResearchView} from '@/lib/baserow/display';
const calls:{kind:string;args:unknown[]}[]=[];
Object.assign(window,{fixtureCalls:calls});
let view:CompanyResearchView;
export function configureFixture(value:CompanyResearchView){view=structuredClone(value);}
const pause=()=>new Promise(resolve=>setTimeout(resolve,350));
export async function refreshCompanyResearch(client:string,revision:number,options:{search?:string;rowId?:number;confirmReplace?:boolean}={}){
 calls.push({kind:'refresh',args:[client,revision,options]});await pause();
 if(options.search&&!options.rowId)return {ok:true,data:{state:'review_required',view:structuredClone(view),message:'Select the correct company, then click Refresh.',total:2,
  candidates:[{rowId:54,name:'Example Plumbing LLC',phone:'+12125550123',city:'Austin',region:'TX',country:'US'},{rowId:55,name:'Example Plumbing LLC',phone:'+12125550999',city:'Dallas',region:'TX',country:'US'}]}};
 if(options.rowId&&options.rowId!==view.rowId&&!options.confirmReplace)return {ok:false,error:'Confirm replacement.'};
 view={...view,rowId:options.rowId??view.rowId,revision:view.revision+1,profileStatus:'pending',profileError:null,bookingReviewRequired:false};
 return {ok:true,data:{state:'pending',view:structuredClone(view),message:'Company details updated. Updating company profile…'}};
}
export async function getCompanyResearch(){calls.push({kind:'status',args:[]});await pause();view={...view,profileStatus:'current'};return structuredClone(view);}
export async function saveCompanyCorrection(...args:unknown[]){calls.push({kind:'correct',args});await pause();return {ok:true,data:null};}
