/** Phase 2 value contract. No API calls, credentials, automatic matching or UI activation. */
export const COMPANY_OVERRIDE_FIELDS = [
  "company_name", "company_phone", "company_email", "owner_first_name", "owner_last_name",
  "city", "region", "country", "website_url", "about_text", "profile_summary",
] as const;
export type CompanyField = typeof COMPANY_OVERRIDE_FIELDS[number];
export type CompanyFields = Record<CompanyField, string | null>;
export type CompanyOverrides = Partial<CompanyFields>;
export type CompanyMatchStatus = "pending" | "linked" | "not_matched" | "review_required" | "failed";
export type CompanySyncStatus = "pending" | "current" | "failed" | "source_missing" | "schema_changed";
export type CompanyProfileStatus = "pending" | "current" | "unavailable" | "failed";
const overrideLimit = (field: CompanyField) => field === "about_text" || field === "profile_summary" ? 20000 :
  field === "website_url" ? 2048 : field === "company_email" ? 320 : field === "company_phone" || field === "country" ? 100 : 300;

/** Presence, not truthiness: an intentional empty string or null remains an override. */
export function effectiveCompanyFields(imported: CompanyFields, overrides: CompanyOverrides): CompanyFields {
  return Object.fromEntries(COMPANY_OVERRIDE_FIELDS.map(field => [field,
    Object.hasOwn(overrides, field) ? overrides[field] ?? null : imported[field],
  ])) as CompanyFields;
}

export function validCompanyOverrides(value: unknown): value is CompanyOverrides {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Object.entries(value).every(([key, item]) => COMPANY_OVERRIDE_FIELDS.includes(key as CompanyField) &&
      (item === null || typeof item === "string" && [...item].length <= overrideLimit(key as CompanyField)));
}

export type CompanyImport = {
  imported_company_name: string;
  imported_company_phone: string | null;
  imported_research_email: string | null;
  imported_owner_first_name: string | null;
  imported_owner_last_name: string | null;
  imported_city: string | null;
  imported_region: string | null;
  imported_country: string | null;
  imported_website_url: string | null;
  imported_about_text: string | null;
  profile_summary: string | null;
};

export function companyImportFields(value: CompanyImport): CompanyFields {
  return {
    company_name: value.imported_company_name, company_phone: value.imported_company_phone,
    // Source field 8162 is mixed research email. It is deliberately not a company-email key.
    company_email: null,
    owner_first_name: value.imported_owner_first_name, owner_last_name: value.imported_owner_last_name,
    city: value.imported_city, region: value.imported_region, country: value.imported_country,
    website_url: value.imported_website_url, about_text: value.imported_about_text,
    profile_summary: value.profile_summary,
  };
}
