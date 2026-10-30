import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList,isIP } from "node:net";
import { request } from "node:https";
import { parse,type DefaultTreeAdapterTypes as Tree } from "parse5";

export class ProfileError extends Error {
  constructor(public readonly code:"unsafe_destination"|"website_unavailable"|"website_timeout"|"website_restricted"|"invalid_content"|"no_useful_text") { super("Company website could not be read safely."); }
}
const denied=new BlockList();
for(const [ip,bits] of [["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],
  ["192.0.0.0",24],["192.0.2.0",24],["192.88.99.0",24],["192.168.0.0",16],["198.18.0.0",15],["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]] as const)denied.addSubnet(ip,bits);
const globalV6=new BlockList();globalV6.addSubnet("2000::",3,"ipv6");
for(const [ip,bits] of [["2001::",23],["2001:db8::",32],["2002::",16],["3fff::",20]] as const)denied.addSubnet(ip,bits,"ipv6");
export function isPublicProfileAddress(value:string):boolean {
  const family=isIP(value);return family===4?!denied.check(value,"ipv4"):family===6&&globalV6.check(value,"ipv6")&&!denied.check(value,"ipv6");
}
export function profileUrl(value:string):URL {
  let url:URL;try{url=new URL(value);}catch{throw new ProfileError("unsafe_destination");}
  if(value.length>2048||url.protocol!=="https:"||url.username||url.password||url.port||isIP(url.hostname)||url.hostname.includes(":")||
    !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(url.hostname)||/(?:^|\.)(?:localhost|local|internal|invalid|test|onion)$/.test(url.hostname))throw new ProfileError("unsafe_destination");
  url.search="";url.hash="";return url;
}
const siteKey=(url:URL)=>url.hostname.replace(/^www\./,"");
type Address={address:string;family:number};
export type WebsiteResponse={status:number;headers:Record<string,string|undefined>;body:string};
export type WebsiteTransport={resolve:(hostname:string)=>Promise<Address[]>;read:(url:URL,address:Address,signal:AbortSignal)=>Promise<WebsiteResponse>};

/** No proxy/global fetch, cookies, application key or provider token is used.
 * DNS is validated before connecting; the socket lookup is pinned to that exact
 * address. Normal certificate/hostname verification remains enabled. */
export const publicWebsiteTransport:WebsiteTransport={
  resolve:host=>lookup(host,{all:true,verbatim:true}),
  read:(url,address,signal)=>new Promise((resolve,reject)=>{
    const req=request(url,{method:"GET",agent:false,servername:url.hostname,rejectUnauthorized:true,family:address.family,
      signal,maxHeaderSize:16384,headers:{Accept:"text/html,text/plain;q=0.8","Accept-Encoding":"identity","User-Agent":"RobotsHelperProfile/1.0"},
      lookup:(_host,options,callback)=>{
        if(typeof options==="object"&&options.all)callback(null,[address]);else callback(null,address.address,address.family);
      }},res=>{
      const status=res.statusCode??0;
      const headers:Record<string,string|undefined>={};for(const key of ["content-type","content-encoding","location"])headers[key]=Array.isArray(res.headers[key])?res.headers[key]![0]:res.headers[key];
      if(status!==200){res.destroy();resolve({status,headers,body:""});return;}
      if(Number(res.headers["content-length"]??0)>524288||headers["content-encoding"]&&headers["content-encoding"]!=="identity"){
        res.destroy();reject(new ProfileError("invalid_content"));return;
      }
      const chunks:Buffer[]=[];let bytes=0;
      res.on("data",(chunk:Buffer)=>{bytes+=chunk.length;if(bytes>524288){res.destroy();reject(new ProfileError("invalid_content"));return;}chunks.push(chunk);});
      res.once("error",reject);res.once("aborted",()=>reject(new ProfileError("website_unavailable")));
      res.once("end",()=>resolve({status,headers,body:Buffer.concat(chunks).toString("utf8")}));
    });
    req.once("socket",socket=>socket.once("secureConnect",()=>{
      const actual=socket.remoteAddress?.replace(/^::ffff:/,"");
      if(!actual||!isPublicProfileAddress(actual)||actual.toLowerCase()!==address.address.toLowerCase())req.destroy(new ProfileError("unsafe_destination"));
    }));
    req.once("error",reject);req.end();
  }),
};

export function extractProfilePage(html:string):{text:string;links:string[];restricted:boolean} {
  const root=parse(html);const paragraphs:string[]=[],links:string[]=[];let body:Tree.Element|undefined,main:Tree.Element|undefined;
  const skip=new Set(["script","style","noscript","template","svg","canvas","iframe","form","nav","header","footer","aside"]);
  const hidden=(e:Tree.Element)=>e.attrs.some(a=>a.name==="hidden"||a.name==="aria-hidden"&&a.value==="true"||a.name==="style"&&/display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.value));
  const text=(node:Tree.Node):string=>"value" in node&&node.nodeName==="#text"?node.value:
    "tagName" in node&&(skip.has(node.tagName)||hidden(node))?"":"childNodes" in node?node.childNodes.map(text).join(" "):"";
  const stack:Tree.Node[]=[root];let count=0;
  while(stack.length){const node=stack.pop()!;if(++count>30000)throw new ProfileError("invalid_content");
    if("tagName" in node){if(node.tagName==="body")body=node;if(node.tagName==="main"||node.tagName==="article")main??=node;
      if(node.tagName==="a"&&links.length<200){const href=node.attrs.find(a=>a.name==="href")?.value;if(href&&href.length<=2048)links.push(href);}
    }
    if("childNodes" in node)stack.push(...[...node.childNodes].reverse());
  }
  const content=main??body??root;
  const walk:Tree.Node[]=[content];
  while(walk.length){const node=walk.pop()!;
    if("tagName" in node){if(skip.has(node.tagName)||hidden(node))continue;
      if(["p","h1","h2","h3","li"].includes(node.tagName)){const value=text(node).replace(/\s+/g," ").trim();if(value.length>=30)paragraphs.push(value);continue;}}
    if("childNodes" in node)walk.push(...[...node.childNodes].reverse());
  }
  const combined=[...new Set(paragraphs)].join("\n").slice(0,16000);
  const visible=text(content).slice(0,20000);
  return {text:combined,links,restricted:/verify (?:you are|that you are) human|checking your browser|access denied|enable javascript and cookies to continue|captcha|sign in to continue/i.test(visible)};
}
export function robotsAllows(robots:string,path:string):boolean {
  if(robots.length>128000)return false;
  const groups:{agents:string[];rules:{allow:boolean;pattern:string}[];delay:boolean}[]=[];let group:typeof groups[number]|undefined,hadRules=false;
  for(const raw of robots.split(/\r?\n/)){const line=raw.replace(/#.*$/,"").trim(),colon=line.indexOf(":");if(colon<0)continue;
    const key=line.slice(0,colon).toLowerCase(),value=line.slice(colon+1).trim();
    if(key==="user-agent"){if(!group||hadRules){group={agents:[],rules:[],delay:false};groups.push(group);hadRules=false;}group.agents.push(value.toLowerCase());}
    else if(group&&["allow","disallow","crawl-delay"].includes(key)){hadRules=true;if(key==="crawl-delay"){group.delay||=Number(value)>0;continue;}if(value)group.rules.push({allow:key==="allow",pattern:value.slice(0,2048)});}
  }
  const specific=groups.filter(g=>g.agents.some(a=>a!=="*"&&"robotshelperprofile".includes(a))),selected=specific.length?specific:groups.filter(g=>g.agents.includes("*"));
  if(selected.some(g=>g.delay))return false;
  const matches=selected.flatMap(g=>g.rules).filter(rule=>{
    const pattern=rule.pattern.replace(/[.+?^${}()|[\]\\]/g,"\\$&").replace(/\*/g,".*").replace(/\\\$$/,"$");
    return new RegExp(`^${pattern}`).test(path);
  }).sort((a,b)=>b.pattern.replace(/\*/g,"").length-a.pattern.replace(/\*/g,"").length||Number(b.allow)-Number(a.allow));
  return matches[0]?.allow??true;
}
export type WebsiteExtract={pages:{url:string;text:string}[]};
export async function readOfficialCompanyWebsite(value:string,options:{transport?:WebsiteTransport;now?:()=>number}={}):Promise<WebsiteExtract> {
  const initial=profileUrl(value),transport=options.transport??publicWebsiteTransport,now=options.now??Date.now,deadline=now()+18000;
  let requests=0;
  async function bounded<T>(work:Promise<T>):Promise<T>{const remaining=deadline-now();if(remaining<=0)throw new ProfileError("website_timeout");
    let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([work,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new ProfileError("website_timeout")),remaining);})]);}finally{if(timer)clearTimeout(timer);}}
  async function get(start:URL,robots:string|null):Promise<{url:URL;response:WebsiteResponse}>{
    let url=start;
    for(let redirects=0;redirects<=2;redirects++){
      url=profileUrl(url.href);if(siteKey(url)!==siteKey(initial)||++requests>8)throw new ProfileError("unsafe_destination");
      if(robots!==null&&!robotsAllows(robots,url.pathname))throw new ProfileError("website_restricted");
      const addresses=await bounded(transport.resolve(url.hostname));
      if(!addresses.length||addresses.length>32||addresses.some(a=>!isPublicProfileAddress(a.address)||isIP(a.address)!==a.family))throw new ProfileError("unsafe_destination");
      const address=addresses.find(a=>a.family===4)??addresses[0]!;
      const remaining=Math.min(7000,deadline-now());if(remaining<=0)throw new ProfileError("website_timeout");
      let response:WebsiteResponse;try{response=await bounded(transport.read(url,address,AbortSignal.timeout(remaining)));}catch(error){
        if(error instanceof ProfileError)throw error;throw new ProfileError(error instanceof Error&&["AbortError","TimeoutError"].includes(error.name)?"website_timeout":"website_unavailable");}
      if([301,302,303,307,308].includes(response.status)){
        if(redirects===2||!response.headers.location)throw new ProfileError("website_unavailable");url=new URL(response.headers.location,url);continue;}
      return {url,response};
    }throw new ProfileError("website_unavailable");
  }
  try{
    const robotsResponse=await get(new URL("/robots.txt",initial),null);
    if(![200,404,410].includes(robotsResponse.response.status))throw new ProfileError("website_restricted");
    const robots=robotsResponse.response.status===200?robotsResponse.response.body:"";
    if(robots.length>128000)throw new ProfileError("invalid_content");
    const home=await get(initial,robots);
    const page=(response:WebsiteResponse)=>{
      if(response.status!==200)throw new ProfileError([401,403].includes(response.status)?"website_restricted":"website_unavailable");
      if(!/^text\/html\b/i.test(response.headers["content-type"]??"")||response.body.length>524288)throw new ProfileError("invalid_content");
      const extracted=extractProfilePage(response.body);if(extracted.restricted)throw new ProfileError("website_restricted");return extracted;
    };
    const homepage=page(home.response);const pages:{url:string;text:string}[]=[];
    if(homepage.text.length>=120)pages.push({url:home.url.href,text:homepage.text});
    const visited=new Set([home.url.href]);
    const about=homepage.links.flatMap(href=>{try{const url=profileUrl(new URL(href,home.url).href);
      return siteKey(url)===siteKey(initial)&&/(?:^|\/)(?:about(?:-us)?|our-company|who-we-are|company)(?:\/|$|[.-])/i.test(url.pathname)?[url]:[];}catch{return[];}});
    for(const url of about){if(visited.has(url.href))continue;visited.add(url.href);if(visited.size>3)break;
      if(!robotsAllows(robots,url.pathname))continue;
      const response=await get(url,robots);if([404,410].includes(response.response.status))continue;
      const extracted=page(response.response);if(extracted.text.length>=120)pages.push({url:response.url.href,text:extracted.text});
    }
    if(!pages.length)throw new ProfileError("no_useful_text");return {pages};
  }catch(error){if(error instanceof ProfileError)throw error;throw new ProfileError("website_unavailable");}
}
