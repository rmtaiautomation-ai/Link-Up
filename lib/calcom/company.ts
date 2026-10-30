/** A missing/blank booking answer never erases an existing CRM company. */
export type CompanyAnswer = { ok: true; company: string | null } | { ok: false; error: string };
const keys = new Set(["company", "company name", "companyname", "company name or organization"]);
function normalize(value: string) { return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " "); }
export function readCompanyAnswer(responses: unknown): CompanyAnswer {
  if (responses == null) return { ok: true, company: null };
  if (typeof responses !== "object" || Array.isArray(responses)) return { ok: false, error: "Invalid booking responses." };
  const values = new Set<string>();
  for (const [key, item] of Object.entries(responses)) {
    const object = item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : null;
    if (!keys.has(normalize(key)) && !(typeof object?.label === "string" && keys.has(normalize(object.label)))) continue;
    const value = object ? ("response" in object ? object.response : object.value) : item;
    if (value == null) continue;
    if (typeof value !== "string") return { ok: false, error: "Invalid company answer." };
    const company = value.trim();
    if (!company) continue;
    if (company.length > 300 || /[\u0000-\u001f\u007f]/.test(company)) return { ok: false, error: "Invalid company answer." };
    values.add(company);
  }
  if (values.size > 1) return { ok: false, error: "Conflicting company answers." };
  return { ok: true, company: values.values().next().value ?? null };
}

/** Company-specific fields only: attendee email/phone are never fallback keys.
 * Invalid optional details flag review without rejecting an otherwise valid booking. */
export type CompanyIdentifiers = {companyPhone?:string|null;companyEmail?:string|null;issue?:"invalid_identifiers"};
export function readCompanyIdentifiers(responses:unknown):CompanyIdentifiers {
  if(!responses||typeof responses!=="object"||Array.isArray(responses))return {};
  const aliases={companyPhone:new Set(["companyphone","company phone","company phone number"]),
    companyEmail:new Set(["companyemail","company email","company email address"])};
  const result:CompanyIdentifiers={};let invalid=false;
  for(const field of ["companyPhone","companyEmail"] as const){
    const values=new Set<string|null>();
    for(const [key,item] of Object.entries(responses)){
      const object=item&&typeof item==="object"&&!Array.isArray(item)?item as Record<string,unknown>:null;
      if(!aliases[field].has(normalize(key))&&!(typeof object?.label==="string"&&aliases[field].has(normalize(object.label))))continue;
      const raw=object?("response" in object?object.response:object.value):item;
      if(raw!=null&&typeof raw!=="string"){invalid=true;continue;}
      const value=typeof raw==="string"?raw.trim():"";
      if(!value){values.add(null);continue;}
      const valid=field==="companyPhone"?value.length<=100&&/^[+\d\s().-]+$/.test(value)&&value.replace(/\D/g,"").length>=6&&value.replace(/\D/g,"").length<=15:
        value.length<=320&&!value.includes("..")&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      if(!valid||/[\u0000-\u001f\u007f]/.test(value)){invalid=true;continue;}
      values.add(field==="companyEmail"?value.toLowerCase():value);
    }
    if(values.size>1)invalid=true;
    if(values.size===1)result[field]=values.values().next().value;
  }
  return invalid?{companyPhone:null,companyEmail:null,issue:"invalid_identifiers"}:result;
}
