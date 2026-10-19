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
