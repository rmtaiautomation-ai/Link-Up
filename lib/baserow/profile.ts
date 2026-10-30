import "server-only";
import { createHash } from "node:crypto";
import { ProfileError,readOfficialCompanyWebsite,type WebsiteExtract } from "./profile-web";
export const PROFILE_GENERATOR_VERSION="source-excerpt-v1";
export type ProfileInput={name:string;rowId:number;preparedSummary:string|null;aboutText:string|null;website:string|null};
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
export function preparedCompanyProfile(input:ProfileInput):SourcedCompanyProfile|null {
  const prepared=useful(input.preparedSummary),description=useful(input.aboutText),text=prepared??description;
  if(!text)return null;
  return {summary:text.slice(0,1600),sourceKind:"baserow",sourceUrl:null,sourceUrls:[],
    contentHash:createHash("sha256").update(JSON.stringify([input.rowId,prepared?"summary":"about",text])).digest("hex"),generatorVersion:PROFILE_GENERATOR_VERSION,
    excerptKind:prepared?"prepared_summary":"source_excerpt",extracts:[{url:null,text:text.slice(0,12000)}]};
}
/** Extractive, literal source text only. No paid model, external prompt or CRM
 * contact information is sent to a summarizer. */
export async function buildCompanyProfile(input:ProfileInput,readWebsite:(url:string)=>Promise<WebsiteExtract>=readOfficialCompanyWebsite):Promise<SourcedCompanyProfile> {
  const prepared=preparedCompanyProfile(input);if(prepared)return prepared;
  if(!input.website)throw new ProfileError("no_useful_text");
  const website=await readWebsite(input.website);
  const pages=website.pages.map(p=>({url:p.url,text:useful(p.text)})).filter((p):p is {url:string;text:string}=>p.text!==null).slice(0,3);
  if(!pages.length)throw new ProfileError("no_useful_text");
  // Prefer the discovered About page. Keep the excerpt verbatim after whitespace
  // normalization, rather than synthesizing unsupported facts across pages.
  const primary=pages.find(p=>/(?:about|our-company|who-we-are)/i.test(new URL(p.url).pathname))??pages[0]!;
  const contentHash=createHash("sha256").update(JSON.stringify(pages.map(p=>[p.url,p.text]))).digest("hex");
  return {summary:primary.text.slice(0,1600),sourceKind:"website",sourceUrl:primary.url,sourceUrls:pages.map(p=>p.url),contentHash,
    generatorVersion:PROFILE_GENERATOR_VERSION,excerptKind:"source_excerpt",extracts:pages.map(p=>({...p,text:p.text.slice(0,12000)}))};
}
