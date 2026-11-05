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
export const COMPANY_IDENTIFIER_FIELDS = ["companyPhone","companyEmail","companyCity","companyRegion","companyCountry"] as const;
export type CompanyIdentifierField = typeof COMPANY_IDENTIFIER_FIELDS[number];
export type CompanyIdentifierIssues = Partial<Record<CompanyIdentifierField,"invalid"|"conflicting">>;
export type CompanyIdentifiers = Partial<Record<CompanyIdentifierField,string|null>> & {issues?:CompanyIdentifierIssues;issue?:"invalid_identifiers"};
export function readCompanyIdentifiers(responses:unknown):CompanyIdentifiers {
  if(!responses||typeof responses!=="object"||Array.isArray(responses))return {};
  const aliases:Record<CompanyIdentifierField,Set<string>>={
    companyPhone:new Set(["companyphone","company phone","company phone number","company business phone","company business phone number"]),
    companyEmail:new Set(["companyemail","company email","company email address"]),
    companyCity:new Set(["companycity","company city"]),
    companyRegion:new Set(["companyregion","company region","company state","companystate","company state or region"]),
    companyCountry:new Set(["companycountry","company country","company country code"])};
  const result:CompanyIdentifiers={},issues:CompanyIdentifierIssues={};
  for(const field of COMPANY_IDENTIFIER_FIELDS){
    const values=new Set<string|null>();let invalid=false,present=false;
    for(const [key,item] of Object.entries(responses)){
      const object=item&&typeof item==="object"&&!Array.isArray(item)?item as Record<string,unknown>:null;
      if(!aliases[field].has(normalize(key))&&!(typeof object?.label==="string"&&aliases[field].has(normalize(object.label))))continue;
      present=true;const raw=object?("response" in object?object.response:object.value):item;
      if(raw!=null&&typeof raw!=="string"){invalid=true;continue;}
      const value=typeof raw==="string"?raw.trim():"";
      if(!value){values.add(null);continue;}
      const valid=field==="companyPhone"?value.length<=100&&/^[+\d\s().-]+$/.test(value)&&value.replace(/\D/g,"").length>=6&&value.replace(/\D/g,"").length<=15:
        field==="companyEmail"?value.length<=320&&!value.includes("..")&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value):
        field==="companyCountry"?/^[a-z]{2}$/i.test(value):value.length<=300;
      if(!valid||/[\u0000-\u001f\u007f]/.test(value)){invalid=true;continue;}
      values.add(field==="companyEmail"?value.toLowerCase():field==="companyCountry"?value.toUpperCase():value.normalize("NFC"));
    }
    if(!present)continue;
    if(invalid||values.size>1){result[field]=null;issues[field]=values.size>1?"conflicting":"invalid";}
    else result[field]=values.values().next().value??null;
  }
  if(Object.keys(issues).length)result.issues=issues;
  return result;
}
