import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { baserowScopeKey, normalizeCompanyEmail, type BaserowScope, type CompanyCandidate, type CompanySnapshot } from "./matching";
import { BASEROW_COMPANY_TABLE_ID, BASEROW_DATABASE_ID, BASEROW_MAPPING_VERSION, REVIEWED_BASEROW_ORIGIN,
  COMPANY_FIELDS, TABLE_CONTRACTS, fieldMetadata, linkedValues, selectValue, sourceText, type BaserowTable } from "./schema";

export type BaserowErrorCode = "configuration" | "scope_mismatch" | "auth" | "rate_limit" | "timeout" | "unavailable" |
  "invalid_response" | "schema_changed" | "incomplete" | "source_missing" | "source_conflict";
export class BaserowError extends Error {
  constructor(public readonly code: BaserowErrorCode, public readonly retryAfterSeconds: number | null = null) {
    super("Company research could not be read safely. Retry or review the source configuration.");
  }
}
export type BaserowConfig = { orgId: string; origin: string; databaseId: number; tableId: number; token: string };
export function reviewedBaserowSchemaHash(): string {
  return createHash("sha256").update(JSON.stringify(TABLE_CONTRACTS)).digest("hex");
}
const configSchema = z.object({ orgId: z.uuid(), origin: z.literal(REVIEWED_BASEROW_ORIGIN),
  databaseId: z.literal(BASEROW_DATABASE_ID), tableId: z.literal(BASEROW_COMPANY_TABLE_ID),
  token: z.string().regex(/^[A-Za-z0-9_-]{10,512}$/) });
export function baserowConfigFromEnvironment(expectedOrgId: string): BaserowConfig {
  const parsed = configSchema.safeParse({ orgId: process.env.BASEROW_ORG_ID,
    origin: process.env.BASEROW_API_BASE_URL, databaseId: Number(process.env.BASEROW_DATABASE_ID),
    tableId: Number(process.env.BASEROW_TABLE_ID), token: process.env.BASEROW_API_TOKEN });
  if (!parsed.success) throw new BaserowError("configuration");
  if (parsed.data.orgId !== expectedOrgId) throw new BaserowError("scope_mismatch");
  return parsed.data;
}

// Share only complete short-lived projections; include tenant/source identity and
// a non-exported credential digest so a rotated token cannot reuse the old cache.
const snapshots = new Map<string, CompanySnapshot>();
const inflight = new Map<string, Promise<CompanySnapshot>>();
const TTL = 60_000, PAGE_SIZE = 200, MAX_ROWS = 5000, MAX_BYTES = 2 * 1024 * 1024;
class Gate {
  active = 0;
  waiting: Array<() => void> = [];
  async run<T>(work: () => Promise<T>, timeout: number): Promise<T> {
    if (this.active >= 2) {
      if (this.waiting.length >= 16) throw new BaserowError("unavailable");
      await new Promise<void>((resolve, reject) => {
        const ready = () => { clearTimeout(timer); resolve(); };
        const timer = setTimeout(() => { this.waiting = this.waiting.filter(item => item !== ready); reject(new BaserowError("timeout")); }, timeout);
        this.waiting.push(ready);
      });
    } else this.active++;
    try { return await work(); } finally {
      const next = this.waiting.shift();
      if (next) next(); else this.active--;
    }
  }
}
const gates = new Map<string, Gate>();
export function baserowReadGate(origin:string){if(!gates.has(origin))gates.set(origin,new Gate());return gates.get(origin)!;}
const pageSchema = z.object({ count: z.number().int().nonnegative().safe(), next: z.string().nullable(),
  results: z.array(z.record(z.string(), z.unknown())).max(PAGE_SIZE) });
const positiveId = z.number().int().positive().safe();
type SourceRow = Record<string, unknown> & { id: number };
type Select = { id: number; value: string } | null;
export type MappedCompanySource = {
  evidence?: import("./staging").SourceEvidence[];
  evidenceTruncated?:boolean;
  sourceTableId?: number;
  sourceContact?: { firstName:string|null;lastName:string|null;title:string|null;email:string|null;phone:string|null };
  sourceLocationHint?: string|null;
  id: number; name: string; phone: string | null; researchEmail: string | null; archived: boolean;
  ownerFirstName: string | null; ownerLastName: string | null; city: string | null; region: string | null; country: string | null;
  website: string | null; domain: string | null; industry: string | null; subIndustry: string | null;
  preparedSummary: string | null; researchNotes: string | null; personalization: string | null;
  contactIds: number[]; outreachIds: number[]; activityIds: number[];
};
export type RelatedResearchRow = { id: number; companyRowIds: number[]; fields: Readonly<Record<string, string | boolean | number[] | null>> };

/** Internal server DAL. The caller must establish membership/worker organization
 * authorization first; the explicit org argument prevents cross-tenant reuse. */
export class BaserowClient {
  readonly scope: BaserowScope;
  #token: string;
  #key: string;
  #fetch: typeof fetch;
  #now: () => number;
  #timeout: number;
  #gate: Gate;
  #schema = new Map<BaserowTable, { expiresAt: number }>();
  constructor(config: BaserowConfig, options: { fetch?: typeof fetch; now?: () => number; timeoutMs?: number } = {}) {
    const parsed = configSchema.safeParse(config);
    if (!parsed.success || options.timeoutMs !== undefined && (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 100 || options.timeoutMs > 8000)) throw new BaserowError("configuration");
    this.scope = Object.freeze({ orgId: config.orgId, origin: config.origin, databaseId: config.databaseId,
      tableId: config.tableId, mappingVersion: BASEROW_MAPPING_VERSION });
    this.#token = config.token;
    this.#key = baserowScopeKey(this.scope) + ":" + createHash("sha256").update(config.token).digest("hex");
    this.#fetch = options.fetch ?? fetch; this.#now = options.now ?? Date.now; this.#timeout = options.timeoutMs ?? 8000;
    if (!gates.has(config.origin)) gates.set(config.origin, new Gate());
    this.#gate = gates.get(config.origin)!;
  }
  #assertOrg(orgId: string) { if (orgId !== this.scope.orgId) throw new BaserowError("scope_mismatch"); }
  async #json(path: string, query: Record<string, string> = {}, deadline = this.#now() + 20000): Promise<unknown> {
    const remaining = Math.min(this.#timeout, deadline - this.#now());
    if (remaining <= 0) throw new BaserowError("timeout");
    const url = new URL(path, this.scope.origin);
    if (url.origin !== REVIEWED_BASEROW_ORIGIN || !/^\/api\/database\/(fields|rows)\/table\/\d+\/(\d+\/)?$/.test(url.pathname)) throw new BaserowError("configuration");
    Object.entries(query).forEach(([key,value]) => url.searchParams.set(key,value));
    return this.#gate.run(async () => {
      try {
        const available = Math.min(this.#timeout, deadline - this.#now());
        if (available <= 0) throw new BaserowError("timeout");
        const response = await this.#fetch(url.toString(), { method: "GET", headers: { Authorization: `Token ${this.#token}`, Accept: "application/json" },
          cache: "no-store", redirect: "error", signal: AbortSignal.timeout(available) });
        if (!response.ok) {
          await response.body?.cancel();
          if (response.status === 404) throw new BaserowError("source_missing");
          if (response.status === 401 || response.status === 403) throw new BaserowError("auth");
          if (response.status === 429) {
            const header = response.headers.get("retry-after");
            const seconds = header && /^\d+$/.test(header) ? Number(header) : header ? Math.ceil((Date.parse(header)-this.#now())/1000) : NaN;
            throw new BaserowError("rate_limit", Number.isFinite(seconds) ? Math.max(0,Math.min(seconds,3600)) : null);
          }
          throw new BaserowError("unavailable");
        }
        if (!/\bapplication\/(?:[a-z0-9.+-]+\+)?json\b/i.test(response.headers.get("content-type") ?? "") ||
          Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) { await response.body?.cancel(); throw new BaserowError("invalid_response"); }
        const reader = response.body?.getReader();
        if (!reader) throw new BaserowError("invalid_response");
        const chunks: Uint8Array[] = []; let bytes = 0;
        try { while (true) {
          const chunk = await reader.read(); if (chunk.done) break;
          bytes += chunk.value.length;
          if (bytes > MAX_BYTES) { await reader.cancel(); throw new BaserowError("invalid_response"); }
          chunks.push(chunk.value);
        } } finally { reader.releaseLock(); }
        try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new BaserowError("invalid_response"); }
      } catch (error) {
        if (error instanceof BaserowError) throw error;
        throw new BaserowError(error instanceof Error && ["AbortError","TimeoutError"].includes(error.name) ? "timeout" : "unavailable");
      }
    }, remaining);
  }
  async #validateSchema(kind: BaserowTable, deadline: number) {
    if ((this.#schema.get(kind)?.expiresAt ?? 0) > this.#now()) return;
    const contract = TABLE_CONTRACTS[kind];
    const parsed = fieldMetadata.safeParse(await this.#json(`/api/database/fields/table/${contract.tableId}/`, {}, deadline));
    if (!parsed.success || new Set(parsed.data.map(field=>field.id)).size !== parsed.data.length) throw new BaserowError("schema_changed");
    for (const expected of contract.fields) {
      const field = parsed.data.find(field => field.id === expected[0]);
      const linkedTable = expected.length > 3 ? expected[3] : undefined;
      if (!field || field.name !== expected[1] || field.type !== expected[2] || linkedTable !== undefined && field.link_row_table_id !== linkedTable) throw new BaserowError("schema_changed");
    }
    this.#schema.set(kind, { expiresAt: this.#now() + TTL });
  }
  #row(kind: BaserowTable, value: unknown, ids: readonly number[]): SourceRow {
    const shape: Record<string, z.ZodType> = { id: positiveId };
    for (const id of ids) {
      const field = TABLE_CONTRACTS[kind].fields.find(field => field[0] === id);
      if (!field) throw new BaserowError("configuration");
      shape[`field_${id}`] = field[2] === "link_row" ? linkedValues : field[2] === "boolean" ? z.boolean() : field[2] === "single_select" ? selectValue : sourceText;
    }
    const parsed = z.object(shape).safeParse(value);
    if (!parsed.success) throw new BaserowError("invalid_response");
    for (const id of ids) {
      const field = TABLE_CONTRACTS[kind].fields.find(field => field[0] === id)!;
      if (field[2] === "link_row") { const links = parsed.data[`field_${id}`] as { id: number }[];
        if (new Set(links.map(link=>link.id)).size !== links.length) throw new BaserowError("invalid_response"); }
    }
    return parsed.data as SourceRow;
  }
  async #allRows(kind: BaserowTable, ids: readonly number[], deadline: number, filters: Record<string,string> = {}, maxRows = MAX_ROWS): Promise<SourceRow[]> {
    const all: SourceRow[] = [], seen = new Set<number>(); let total: number | undefined;
    for (let page = 1; page <= Math.ceil(maxRows/PAGE_SIZE); page++) {
      const parsed = pageSchema.safeParse(await this.#json(`/api/database/rows/table/${TABLE_CONTRACTS[kind].tableId}/`,
        { ...filters, page: String(page), size: String(PAGE_SIZE), include: ids.map(id=>`field_${id}`).join(",") }, deadline));
      if (!parsed.success) throw new BaserowError("invalid_response");
      const body = parsed.data;
      if (body.count > maxRows || total !== undefined && total !== body.count) throw new BaserowError("incomplete");
      total = body.count;
      const expected = Math.min(PAGE_SIZE, Math.max(0,total-(page-1)*PAGE_SIZE));
      const more = page*PAGE_SIZE < total;
      if (body.results.length !== expected || Boolean(body.next) !== more) throw new BaserowError("incomplete");
      for (const item of body.results) {
        const row = this.#row(kind,item,ids);
        if (seen.has(row.id)) throw new BaserowError("incomplete");
        seen.add(row.id); all.push(row);
      }
      // Construct every request ourselves. Never follow the provider's next URL
      // or forward the database token to a different origin.
      if (!more) return all;
    }
    throw new BaserowError("incomplete");
  }
  #candidate(row: SourceRow): CompanyCandidate {
    const name = row[`field_${COMPANY_FIELDS.name}`] as string | null;
    if (!name?.trim() || name.length > 300 || /[\u0000-\u001f\u007f]/.test(name)) throw new BaserowError("invalid_response");
    const phone = row[`field_${COMPANY_FIELDS.phone}`] as string | null;
    return Object.freeze({ id: row.id, name, phones: Object.freeze(phone ? [phone] : []),
      country: (row[`field_${COMPANY_FIELDS.country}`] as Select)?.value ?? null,
      city: row[`field_${COMPANY_FIELDS.city}`] as string|null, region: row[`field_${COMPANY_FIELDS.region}`] as string|null, companyEmails: Object.freeze([]), archived: row[`field_${COMPANY_FIELDS.archived}`] as boolean });
  }
  async companySnapshot(orgId: string): Promise<CompanySnapshot> {
    this.#assertOrg(orgId);
    const cached = snapshots.get(this.#key);
    if (cached && cached.expiresAt > this.#now() && cached.observedAt <= this.#now()) return cached;
    const loading = inflight.get(this.#key); if (loading) return loading;
    const work = (async () => {
      const observedAt = this.#now(), deadline = observedAt + 20000;
      await this.#validateSchema("companies",deadline);
      const rows = await this.#allRows("companies",[COMPANY_FIELDS.name,COMPANY_FIELDS.phone,COMPANY_FIELDS.city,COMPANY_FIELDS.region,COMPANY_FIELDS.country,COMPANY_FIELDS.archived],deadline);
      const result: CompanySnapshot = Object.freeze({ scope:this.scope, observedAt, expiresAt:Math.min(observedAt+TTL,this.#schema.get("companies")!.expiresAt),
        complete:true,sourceCount:rows.length,candidates:Object.freeze(rows.map(row=>this.#candidate(row))),companyEmailSourceAvailable:false });
      if (snapshots.size >= 16 && !snapshots.has(this.#key)) snapshots.delete(snapshots.keys().next().value!);
      snapshots.set(this.#key,result); return result;
    })();
    inflight.set(this.#key,work);
    try { return await work; } finally { inflight.delete(this.#key); }
  }
  async companyById(orgId: string, rowId: number): Promise<MappedCompanySource> {
    this.#assertOrg(orgId); if (!positiveId.safeParse(rowId).success) throw new BaserowError("configuration");
    const deadline=this.#now()+20000;
    await this.#validateSchema("companies",deadline);
    const ids=TABLE_CONTRACTS.companies.fields.map(field=>field[0]);
    const row=this.#row("companies",await this.#json(`/api/database/rows/table/${this.scope.tableId}/${rowId}/`,{include:ids.map(id=>`field_${id}`).join(",")},deadline),ids);
    if (row.id!==rowId) throw new BaserowError("invalid_response");
    const candidate=this.#candidate(row);
    const text=(id:number)=>row[`field_${id}`] as string|null;
    const links=(id:number)=>(row[`field_${id}`] as {id:number}[]).map(value=>value.id);
    return {id:row.id,name:candidate.name,phone:text(COMPANY_FIELDS.phone),researchEmail:text(COMPANY_FIELDS.researchEmail),archived:candidate.archived,
      ownerFirstName:text(COMPANY_FIELDS.ownerFirst),ownerLastName:text(COMPANY_FIELDS.ownerLast),city:text(COMPANY_FIELDS.city),region:text(COMPANY_FIELDS.region),country:candidate.country,
      website:text(COMPANY_FIELDS.website),domain:text(COMPANY_FIELDS.domain),industry:(row[`field_${COMPANY_FIELDS.industry}`] as Select)?.value??null,subIndustry:text(COMPANY_FIELDS.subIndustry),
      preparedSummary:text(COMPANY_FIELDS.preparedSummary),researchNotes:text(COMPANY_FIELDS.researchNotes),personalization:text(COMPANY_FIELDS.personalization),
      contactIds:links(COMPANY_FIELDS.contacts),outreachIds:links(COMPANY_FIELDS.outreach),activityIds:links(COMPANY_FIELDS.activities)};
  }
  /** Email discovers possible research associations only. It never verifies the
   * company or changes the booking contact. Orphan contacts do not invent links. */
  async contactEmailCompanyRows(orgId:string,email:string):Promise<number[]> {
    this.#assertOrg(orgId);const key=normalizeCompanyEmail(email);if(!key)return [];
    const deadline=this.#now()+20000;
    await this.#validateSchema("companies",deadline);await this.#validateSchema("contacts",deadline);
    const companies=await this.#allRows("companies",[COMPANY_FIELDS.name,COMPANY_FIELDS.researchEmail,COMPANY_FIELDS.archived],deadline);
    const ids=new Set(companies.filter(r=>r[`field_${COMPANY_FIELDS.archived}`]===false&&normalizeCompanyEmail(r[`field_${COMPANY_FIELDS.researchEmail}`] as string|null)===key).map(r=>r.id));
    const contacts=await this.#allRows("contacts",[8252,8258],deadline,{},5000);
    for(const c of contacts)if(normalizeCompanyEmail(c.field_8252 as string|null)===key)for(const link of c.field_8258 as {id:number}[])ids.add(link.id);
    return [...ids].filter(id=>companies.some(c=>c.id===id&&c[`field_${COMPANY_FIELDS.archived}`]===false));
  }
  async relatedRows(orgId: string, kind: Exclude<BaserowTable,"companies">, companyRowId: number): Promise<RelatedResearchRow[]> {
    this.#assertOrg(orgId); if (!positiveId.safeParse(companyRowId).success || !["contacts","outreach","activities"].includes(kind)) throw new BaserowError("configuration");
    const deadline=this.#now()+20000;
    await this.#validateSchema(kind,deadline);
    const companyFields=kind==="contacts"?[8258]:kind==="outreach"?[8220,8245]:[8207];
    // Keep the link fields in the projection and filter through their exact IDs.
    // Unrelated source automation must not change this company's page count.
    const filters:Record<string,string>={filter_type:"OR"};
    for(const field of companyFields)filters[`filter__field_${field}__link_row_has`]=String(companyRowId);
    const rows=await this.#allRows(kind,TABLE_CONTRACTS[kind].fields.map(field=>field[0]),deadline,filters,1000);
    const related:RelatedResearchRow[]=[];
    for(const row of rows){
      const lists=companyFields.map(id=>(row[`field_${id}`] as {id:number}[]).map(link=>link.id));
      if(kind==="outreach"&&lists.every(values=>values.length)&&!lists[0]!.some(id=>lists[1]!.includes(id))) throw new BaserowError("source_conflict");
      const companyRowIds=[...new Set(lists.flat())];
      if(!companyRowIds.includes(companyRowId))throw new BaserowError("invalid_response");
      const fields:Record<string,string|boolean|number[]|null>={};
      for(const contract of TABLE_CONTRACTS[kind].fields){const value=row[`field_${contract[0]}`];
        fields[`field_${contract[0]}`]=contract[2]==="link_row"?(value as {id:number}[]).map(link=>link.id):contract[2]==="single_select"?(value as Select)?.value??null:value as string|boolean|null;}
      related.push({id:row.id,companyRowIds,fields:Object.freeze(fields)});
    }
    return related;
  }
}
