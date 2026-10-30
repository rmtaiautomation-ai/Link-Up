import { expect, test } from "vitest";
import { companyImportFields, effectiveCompanyFields, validCompanyOverrides, type CompanyImport } from "@/lib/baserow/model";

const row: CompanyImport = {
  imported_company_name: "Company", imported_company_phone: "+12025550123", imported_research_email: "contact@example.com",
  imported_owner_first_name: null, imported_owner_last_name: null, imported_city: "City", imported_region: null,
  imported_country: "US", imported_website_url: "https://example.com", imported_about_text: null, profile_summary: "Source summary",
};
test("mixed research email never becomes a company-email matching/display value", () => {
  expect(companyImportFields(row).company_email).toBeNull();
  expect(row.imported_research_email).toBe("contact@example.com");
});
test("explicit blank and null override source values; clearing a key reveals the current source", () => {
  const imported = companyImportFields(row);
  expect(effectiveCompanyFields(imported, { city: "", profile_summary: null })).toMatchObject({ city: "", profile_summary: null });
  expect(effectiveCompanyFields({ ...imported, city: "Updated source" }, {}).city).toBe("Updated source");
});
test("a local correction equal to an earlier import remains an explicit override on later refresh", () => {
  const imported = companyImportFields(row);
  expect(effectiveCompanyFields({ ...imported, city: "New source" }, { city: "City" }).city).toBe("City");
});
test("one contact's overrides do not mutate shared source data or another contact's view", () => {
  const imported = companyImportFields(row);
  expect(effectiveCompanyFields(imported, { company_name: "Local name" }).company_name).toBe("Local name");
  expect(effectiveCompanyFields(imported, {}).company_name).toBe("Company");
});
test.each([null, [], "text", new Date(), { pipeline_stage: "won" }, { company_name: 123 }, { city: {} }, { profile_summary: "a".repeat(20001) }, { company_name: "a".repeat(301) }])(
  "override contract rejects unrelated CRM fields and invalid payloads (%j)", value => expect(validCompanyOverrides(value)).toBe(false),
);
test("Unicode character limits agree with PostgreSQL character length", () => {
  expect(validCompanyOverrides({ profile_summary: "😀".repeat(20000) })).toBe(true);
  expect(validCompanyOverrides({ company_email: null, about_text: "" })).toBe(true);
});
