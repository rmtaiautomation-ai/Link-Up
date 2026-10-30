// Only the dedicated Vite fixture config aliases this file. Never production.
const calls:{kind:string;args:unknown[]}[]=[];
Object.assign(window,{fixtureCalls:calls});
const pause=()=>new Promise(resolve=>setTimeout(resolve,350));
export async function findBaserowCompany(...args:unknown[]){calls.push({kind:"find",args});await pause();return {ok:true,data:{candidates:[{rowId:54,name:"Example Plumbing LLC",phone:"+12125550123",country:"US"},{rowId:55,name:"Example Plumbing LLC",phone:"+12125550999",country:"US"}],total:2}};}
export async function importBaserowCompany(...args:unknown[]){calls.push({kind:"import",args});await pause();return {ok:true,data:null};}
export async function saveCompanyCorrection(...args:unknown[]){calls.push({kind:"correct",args});await pause();return {ok:true,data:null};}
export async function refreshCompanyProfile(...args:unknown[]){calls.push({kind:"profile",args});await pause();return {ok:true,data:null};}
