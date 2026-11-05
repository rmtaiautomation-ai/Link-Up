import { expect, test } from "vitest";
// Historical expectations are pinned to legacy queued jobs; new policy cases are in baserow-phone-city-policy.test.ts.
import { matchLegacyBaserowCompany as matchBaserowCompany, normalizeCompanyName, normalizeCompanyEmail, normalizeCompanyPhone,
  type BaserowScope, type CompanyCandidate, type CompanySnapshot } from "@/lib/baserow/matching";
const scope: BaserowScope = { orgId: "org-a", origin: "https://source.example", databaseId: 263, tableId: 847, mappingVersion: 1 };
const candidate = (id: number, changes: Partial<CompanyCandidate> = {}): CompanyCandidate => ({ id, name: "ABC Plumbing, Inc.", phones: [], country: "US", companyEmails: [], archived: false, ...changes });
const snapshot = (rows: CompanyCandidate[], changes: Partial<CompanySnapshot> = {}): CompanySnapshot => ({ scope, observedAt: 1000, expiresAt: 61000,
  complete: true, sourceCount: rows.length, candidates: rows, companyEmailSourceAvailable: true, ...changes });
const match = (rows: CompanyCandidate[], input = {}, changes = {}) => matchBaserowCompany({ companyName: " ABC Plumbing Inc ", ...input }, snapshot(rows,changes), scope, 1001);

test("unique normalized name does not require optional phone/email or reject their nonmatches", () => {
  expect(match([candidate(1)], { companyPhone: "+442079460123", companyEmail: "other@example.com" })).toEqual({ status: "linked", method: "unique_name", candidateId: 1 });
});
test("no matching normalized name never imports an unrelated phone/email match", () => {
  expect(match([candidate(1,{ name: "Other company", phones:["+12025550123"] })], { companyPhone: "+12025550123" })).toEqual({ status: "not_matched", candidateIds: [] });
});
test("duplicate names select by company phone using explicit country context", () => {
  expect(match([candidate(1,{ phones:["+1 (202) 555-0123"] }),candidate(2,{phones:["+12025550124"]})],{companyPhone:"202-555-0123",country:"US"})).toEqual({status:"linked",method:"company_phone",candidateId:1});
});
test("company email resolves duplicate names when phone has no result", () => {
  expect(match([candidate(1,{companyEmails:["Info@abc.example"]}),candidate(2,{companyEmails:["help@abc.example"]})],{companyPhone:"+442079460123",companyEmail:" INFO@ABC.EXAMPLE "})).toEqual({status:"linked",method:"company_email",candidateId:1});
});
test("shared phones can be resolved by verified company email", () => {
  expect(match([candidate(1,{phones:["+12025550123"],companyEmails:["one@abc.example"]}),candidate(2,{phones:["+12025550123"],companyEmails:["two@abc.example"]})],{companyPhone:"+12025550123",companyEmail:"two@abc.example"})).toEqual({status:"linked",method:"company_email",candidateId:2});
});
test("unique phone never hides a conflicting company-email result", () => {
  expect(match([candidate(1,{phones:["+12025550123"],companyEmails:["one@abc.example"]}),candidate(2,{companyEmails:["two@abc.example"]})],{companyPhone:"+12025550123",companyEmail:"two@abc.example"})).toMatchObject({status:"review_required",reason:"conflicting_identifiers",candidateIds:[1,2]});
});
test("disjoint nonunique identifier sets are also conflicts", () => {
  expect(match([candidate(1,{phones:["+12025550123"]}),candidate(2,{phones:["+12025550123"]}),candidate(3,{companyEmails:["same@abc.example"]}),candidate(4,{companyEmails:["same@abc.example"]})],{companyPhone:"+12025550123",companyEmail:"same@abc.example"})).toMatchObject({status:"review_required",reason:"conflicting_identifiers"});
});
test("overlapping ambiguous email evidence supports an otherwise unique phone result", () => {
  expect(match([candidate(1,{phones:["+12025550123"],companyEmails:["same@abc.example"]}),candidate(2,{companyEmails:["same@abc.example"]})],{companyPhone:"+12025550123",companyEmail:"same@abc.example"})).toEqual({status:"linked",method:"company_phone",candidateId:1});
});
test("multiple phone/email fields are evaluated within the same name candidate set", () => {
  expect(match([candidate(1,{phones:["+12025550124","+12025550123"],companyEmails:["one@abc.example","two@abc.example"]}),candidate(2)],{companyPhone:"+12025550123",companyEmail:"two@abc.example"})).toEqual({status:"linked",method:"company_phone",candidateId:1});
});
test("mixed/unavailable source email cannot resolve a duplicate even if candidate data was incorrectly supplied", () => {
  expect(match([candidate(1,{companyEmails:["contact@example.com"]}),candidate(2)],{companyEmail:"contact@example.com"},{companyEmailSourceAvailable:false})).toMatchObject({status:"review_required",reason:"company_email_source_unavailable"});
});
test("current source without company email can still resolve a reliable unique phone", () => {
  expect(match([candidate(1,{phones:["+12025550123"]}),candidate(2)],{companyPhone:"+12025550123",companyEmail:"unknown@example.com"},{companyEmailSourceAvailable:false})).toEqual({status:"linked",method:"company_phone",candidateId:1});
});
test("unresolved duplicates never select the first row", () => {
  expect(match([candidate(2),candidate(1)])).toEqual({status:"review_required",reason:"ambiguous",candidateIds:[1,2]});
});
test("an archived name candidate blocks automatic selection", () => {
  expect(match([candidate(1,{archived:true})])).toMatchObject({status:"review_required",reason:"archived_source"});
  expect(match([candidate(1),candidate(2,{archived:true})])).toMatchObject({status:"review_required",reason:"archived_source"});
});
test.each([{complete:false},{sourceCount:2},{candidates:[candidate(1),candidate(1)],sourceCount:2}])("partial or duplicate snapshots do not establish uniqueness (%j)", changes => {
  expect(match([candidate(1)],{},changes)).toMatchObject({status:"pending",reason:"snapshot_incomplete"});
});
test.each([{expiresAt:1001},{observedAt:2000},{observedAt:-60000,expiresAt:1e10}])("stale, future or excessive TTL snapshots are unusable (%j)", changes => {
  expect(match([candidate(1)],{},changes)).toMatchObject({status:"pending",reason:"snapshot_stale"});
});
test.each(["orgId","origin","tableId","databaseId","mappingVersion"])("source-scope mismatch is rejected (%s)", key => {
  expect(matchBaserowCompany({companyName:"ABC Plumbing Inc"},snapshot([candidate(1)]),{...scope,[key]:"wrong"} as BaserowScope,1001)).toMatchObject({status:"pending",reason:"scope_mismatch"});
});
test.each(["", "   ", ".,", "x".repeat(301), "bad\nname"])("invalid company input %j cannot be matched", companyName => {
  expect(match([candidate(1)],{companyName})).toMatchObject({status:"pending",reason:"invalid_input"});
});
test("name normalization preserves legal suffixes, accents, ampersands and meaningful symbols", () => {
  expect(normalizeCompanyName(" ACME, Inc. ")).toBe("acme inc");
  expect(normalizeCompanyName("Cafe\u0301 & Sons LLC")).toBe("café & sons llc");
  expect(match([candidate(1,{name:"ABC Plumbing LLC"})])).toEqual({status:"not_matched",candidateIds:[]});
});
test("phone normalization never guesses a country or matches a suffix/extension", () => {
  expect(normalizeCompanyPhone("2025550123")).toBeNull();
  expect(normalizeCompanyPhone("020 7946 0123","GB")).toBe("GB:02079460123");
  expect(normalizeCompanyPhone("+44 20 7946 0123")).toBe("+442079460123");
  expect(normalizeCompanyPhone("+1 202 555 0123 ext 9","US")).toBeNull();
  expect(normalizeCompanyPhone("12025550123","US")).toBe("+12025550123");
});
test("email normalization preserves plus tags and dots, rejecting malformed addresses", () => {
  expect(normalizeCompanyEmail(" A.B+offer@EXAMPLE.COM ")).toBe("a.b+offer@example.com");
  expect(normalizeCompanyEmail("mailto:a@example.com")).toBeNull();
  expect(normalizeCompanyEmail("two@@example.com")).toBeNull();
});
