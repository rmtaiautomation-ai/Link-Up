/** Pure matching contract. Research/contact email must never populate companyEmails. */
export type BaserowScope = { orgId: string; origin: string; databaseId: number; tableId: number; mappingVersion: number };
export type CompanyCandidate = { id: number; name: string; phones: readonly string[]; country: string | null;
  companyEmails: readonly string[]; archived: boolean };
export type CompanySnapshot = { scope: BaserowScope; observedAt: number; expiresAt: number; complete: boolean;
  sourceCount: number; candidates: readonly CompanyCandidate[]; companyEmailSourceAvailable: boolean };
export type CompanyMatchInput = { companyName: string; companyPhone?: string | null; companyEmail?: string | null; country?: string | null };
export const MAX_COMPANY_SNAPSHOT_AGE_MS = 60_000;
export type CompanyMatch =
  | { status: "pending"; reason: "scope_mismatch" | "snapshot_incomplete" | "snapshot_stale" | "invalid_input" }
  | { status: "not_matched"; candidateIds: [] }
  | { status: "review_required"; reason: "ambiguous" | "conflicting_identifiers" | "company_email_source_unavailable" | "archived_source"; candidateIds: number[] }
  | { status: "linked"; method: "unique_name" | "company_phone" | "company_email"; candidateId: number };

export function baserowScopeKey(scope: BaserowScope): string {
  return JSON.stringify([scope.orgId, scope.origin, scope.databaseId, scope.tableId, scope.mappingVersion]);
}
export function normalizeCompanyName(value: string): string {
  return value.normalize("NFC").trim().toLowerCase().replace(/[.,]/g, "").replace(/[‘’]/g, "'").replace(/\s+/g, " ");
}
export function normalizeCompanyEmail(value: string | null | undefined): string | null {
  const email = typeof value === "string" ? value.trim().toLowerCase() : null;
  return email && email.length <= 320 && !email.includes("..") &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email) ? email : null;
}
export function normalizeCompanyPhone(value: string | null | undefined, country?: string | null): string | null {
  if (typeof value !== "string" || !value || value.length > 100 || !/^[+\d\s().-]+$/.test(value.trim())) return null;
  const raw = value.trim(), digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+") && /^\+[\d\s().-]+$/.test(raw) && /^[1-9]\d{7,14}$/.test(digits)) return `+${digits}`;
  if (raw.includes("+")) return null;
  const region = typeof country === "string" ? country.trim().toUpperCase() : null;
  if (region === "US" || region === "CA") {
    if (/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return `+1${digits}`;
    if (/^1[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return `+${digits}`;
    return null;
  }
  // Without a verified numbering plan, compare national numbers only in the same
  // explicitly supplied country. Never guess +1, drop a trunk zero or match a suffix.
  return region && /^[A-Z]{2}$/.test(region) && /^\d{6,15}$/.test(digits) ? `${region}:${digits}` : null;
}

export function matchBaserowCompany(input: CompanyMatchInput, snapshot: CompanySnapshot, expected: BaserowScope, now = Date.now()): CompanyMatch {
  if (baserowScopeKey(snapshot.scope) !== baserowScopeKey(expected)) return { status: "pending", reason: "scope_mismatch" };
  const ids = snapshot.candidates.map(row => row.id);
  if (!snapshot.complete || snapshot.sourceCount !== ids.length || new Set(ids).size !== ids.length ||
    ids.some(id => !Number.isSafeInteger(id) || id < 1)) return { status: "pending", reason: "snapshot_incomplete" };
  if (!Number.isFinite(now) || !Number.isFinite(snapshot.observedAt) || !Number.isFinite(snapshot.expiresAt) ||
    snapshot.observedAt > now || snapshot.expiresAt <= now || snapshot.expiresAt <= snapshot.observedAt ||
    snapshot.expiresAt-snapshot.observedAt > MAX_COMPANY_SNAPSHOT_AGE_MS || now-snapshot.observedAt >= MAX_COMPANY_SNAPSHOT_AGE_MS) return { status: "pending", reason: "snapshot_stale" };
  if (typeof input.companyName !== "string" || input.companyName.length > 300 || /[\u0000-\u001f\u007f]/.test(input.companyName) || !normalizeCompanyName(input.companyName)) return { status: "pending", reason: "invalid_input" };
  const candidates = snapshot.candidates.filter(row => normalizeCompanyName(row.name) === normalizeCompanyName(input.companyName));
  if (!candidates.length) return { status: "not_matched", candidateIds: [] };
  const candidateIds = candidates.map(row => row.id).sort((a,b) => a-b);
  if (candidates.some(row => row.archived)) return { status: "review_required", reason: "archived_source", candidateIds };
  // Rule A: optional disambiguators are not prerequisites for a unique name.
  if (candidates.length === 1) return { status: "linked", method: "unique_name", candidateId: candidates[0]!.id };
  const phone = normalizeCompanyPhone(input.companyPhone, input.country);
  const email = normalizeCompanyEmail(input.companyEmail);
  const phones = phone ? candidates.filter(row => row.phones.some(value => normalizeCompanyPhone(value, row.country) === phone)) : [];
  const emails = email && snapshot.companyEmailSourceAvailable ? candidates.filter(row => row.companyEmails.some(value => normalizeCompanyEmail(value) === email)) : [];
  if (phones.length && emails.length && !phones.some(phoneRow => emails.some(emailRow => emailRow.id === phoneRow.id))) {
    return { status: "review_required", reason: "conflicting_identifiers", candidateIds };
  }
  if (phones.length === 1) return { status: "linked", method: "company_phone", candidateId: phones[0]!.id };
  if (emails.length === 1) return { status: "linked", method: "company_email", candidateId: emails[0]!.id };
  return { status: "review_required", reason: email && !snapshot.companyEmailSourceAvailable ? "company_email_source_unavailable" : "ambiguous", candidateIds };
}
