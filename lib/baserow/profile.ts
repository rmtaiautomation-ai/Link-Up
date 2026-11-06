import "server-only";
import { createHash } from "node:crypto";
import { ProfileError,readOfficialCompanyWebsite,type WebsiteExtract } from "./profile-web";
export const PROFILE_GENERATOR_VERSION="source-summary-v2";
export type ProfileInput={tableId?:number;name:string;rowId:number;preparedSummary:string|null;aboutText:string|null;website:string|null};
export type SourcedCompanyProfile={summary:string;sourceKind:"baserow"|"website";sourceUrl:string|null;sourceUrls:string[];
  contentHash:string;generatorVersion:typeof PROFILE_GENERATOR_VERSION;excerptKind:"prepared_summary"|"source_excerpt";
  extracts:{url:string|null;text:string}[]};
const normalize=(value:string)=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").replace(/\s+/g," ").trim();
function useful(value:string|null):string|null {
  if(!value)return null;const text=normalize(value);
  if(text.length<120||text.length>20000||!/[a-z]{3}/i.test(text)||/^(?:n\/a|none|unknown|no (?:data|information)|not available|lorem ipsum|coming soon)\b/i.test(text))return null;
  // Conservative rejection; there is no instruction-following model in this path.
  if(/ignore (?:all |any |the )?(?:previous|prior|system) instructions|system prompt|you are (?:an? )?(?:ai|assistant)|api[_ -]?key|access[_ -]?token|\b(?:job[_ ]id|scrape[_ ]status)\b/i.test(text))return null;
  return text;
}
/** An extractive summary selects intact source sentences; it never rewrites or
 * infers company facts. Prefer coverage of services, customers and service area
 * over navigation, calls to action or the first characters of a page. */
export function summarizeCompanyText(name:string,pages:{url:string|null;text:string}[]):string {
  const topics=[/\b(?:provid\w*|speciali[sz]\w*|offer\w*|install\w*|repair\w*|manufactur\w*|design\w*|represent\w*|lawyers?|attorneys?|supply|supplies|services?|solutions?)\b/i,
    /\b(?:customers?|clients?|individuals?|homeowners?|businesses|residential|commercial|industr\w*|contractors?)\b/i,
    /\b(?:serving|serves?|located|based|region|area|throughout|across|county|counties|state|cities|city)\b/i,
    /\b(?:founded|established|family|since|experience|years?|team)\b/i];
  const words=name.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(w=>!['the','inc','llc','ltd','company'].includes(w))??[];
  const sentences: {text:string;topics:number[];score:number;order:number}[]=[];const seen=new Set<string>();
  const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
  for(const page of pages){for(const part of segmenter.segment(page.text)){
    const text=normalize(part.segment),key=text.toLowerCase();
    if(text.length<30||text.length>700||seen.has(key)||text.includes('?')||/\b(?:cookie|privacy policy|all rights reserved|click here|sign up|subscribe|accept all|captcha|testimonials|discover why|free evaluation|contact us|call us)\b/i.test(text))continue;
    seen.add(key);const covered=topics.flatMap((topic,index)=>topic.test(text)?[index]:[]);
    if(!covered.length)continue;
    sentences.push({text,topics:covered,score:covered.length*3+(words.some(w=>key.includes(w))?2:0)-(/\b(?:you|your)\b/i.test(text)?3:0),order:sentences.length});
  }}
  const selected:typeof sentences=[];const covered=new Set<number>();let length=0;
  while(selected.length<5){const next=sentences.filter(s=>!selected.includes(s)&&length+s.text.length+(selected.length?1:0)<=1600)
    .sort((a,b)=>(b.score+b.topics.filter(t=>!covered.has(t)).length*4)-(a.score+a.topics.filter(t=>!covered.has(t)).length*4)||a.order-b.order)[0];
    if(!next)break;selected.push(next);next.topics.forEach(t=>covered.add(t));length+=next.text.length+(selected.length>1?1:0);
  }
  const summary=selected.sort((a,b)=>a.order-b.order).map(s=>s.text).join(' ');
  if(summary.length<120)throw new ProfileError('no_useful_text');return summary;
}
export function preparedCompanyProfile(input:ProfileInput):SourcedCompanyProfile|null {
  const prepared=useful(input.preparedSummary),description=useful(input.aboutText),text=prepared??description;
  if(!text)return null;
  return {summary:prepared&&text.length<=1600?text:summarizeCompanyText(input.name,[{url:null,text}]),sourceKind:"baserow",sourceUrl:null,sourceUrls:[],
    contentHash:createHash("sha256").update(JSON.stringify([input.rowId,prepared?"summary":"about",text])).digest("hex"),generatorVersion:PROFILE_GENERATOR_VERSION,
    excerptKind:prepared?"prepared_summary":"source_excerpt",extracts:[{url:null,text:text.slice(0,12000)}]};
}
/** Extractive, literal source text only. No paid model, external prompt or CRM
 * contact information is sent to a summarizer. */
export async function buildCompanyProfile(input:ProfileInput,readWebsite:(url:string)=>Promise<WebsiteExtract>=readOfficialCompanyWebsite):Promise<SourcedCompanyProfile> {
  const prepared=preparedCompanyProfile(input);if(prepared)return prepared;
  if(!input.website)throw new ProfileError("no_useful_text");
  const website=await readWebsite(input.website);
  const pages=website.pages.map(p=>({url:p.url,text:useful(p.text.slice(0,12000))})).filter((p):p is {url:string;text:string}=>p.text!==null).slice(0,3);
  if(!pages.length)throw new ProfileError("no_useful_text");
  // Prefer the About page for provenance and sentence order. Every selected
  // sentence remains verbatim and all source URLs are retained.
  const primary=pages.find(p=>/(?:about|our-company|who-we-are)/i.test(new URL(p.url).pathname))??pages[0]!;
  const contentHash=createHash("sha256").update(JSON.stringify(pages.map(p=>[p.url,p.text]))).digest("hex");
  return {summary:summarizeCompanyText(input.name,[primary,...pages.filter(p=>p!==primary)]),sourceKind:"website",sourceUrl:primary.url,sourceUrls:pages.map(p=>p.url),contentHash,
    generatorVersion:PROFILE_GENERATOR_VERSION,excerptKind:"source_excerpt",extracts:pages.map(p=>({...p,text:p.text.slice(0,12000)}))};
}
