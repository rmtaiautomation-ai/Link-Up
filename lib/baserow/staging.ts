/** Reviewed staging source identities. A row number is never an identity alone. */
import { matchBaserowCompany, normalizeCompanyName, type CompanyCandidate, type CompanyMatchInput, type CompanySnapshot } from "./matching";
import {z} from "zod";
export const STAGING_COVERAGE_VERSION = 2;
// November 6 owner direction: activate only tables with meaningful prospect data.
// Roofing/HVAC contain blank placeholders; Video Production Queue is empty.
export const STAGING_PROSPECT_TABLES = [841, 847] as const;
export type StagingTableId = 847|841|842|845;
export type SourceRef = { tableId: StagingTableId; rowId: number };
export type SourceEvidence={tableId:848|851|854;rowId:number;kind:"service"|"opportunity"|"reply";title:string|null;summary:string|null;status:string|null;date:string|null;url:string|null};
export const sourceEvidenceSchema=z.array(z.object({tableId:z.union([z.literal(848),z.literal(851),z.literal(854)]),rowId:z.number().int().positive().safe(),kind:z.enum(["service","opportunity","reply"]),title:z.string().max(300).nullable(),summary:z.string().max(1000).nullable(),status:z.string().max(300).nullable(),date:z.string().max(100).nullable(),url:z.string().max(2048).nullable()}).strict()).max(100);
export const STAGING_TABLE_NAMES: Record<StagingTableId, string> = {
  847: "RHIE_Companies", 841: "Solar Leads Master", 842: "Roofing Leads Master", 845: "HVAC Leads Master",
};
// Lead master phone/city columns have not been confirmed as company-specific.
// Keep them as research evidence; explicit selection is available without guessing.
export const LEAD_FIELDS = {
  841: { name:8033, first:8034, last:8035, title:8036, email:8037, phone:8038, website:8039, category:8041, locationHint:8042 },
  842: { name:8059, first:8060, last:8061, title:8062, email:8063, phone:8064, website:8065, category:8067, locationHint:8068 },
  845: { name:8114, first:8115, last:8116, title:8117, email:8118, phone:8119, website:8120, category:8122, locationHint:8123 },
} as const;
export const sourceRefKey = (ref: SourceRef) => `${ref.tableId}:${ref.rowId}`;
export function validSourceRef(value: {tableId:number;rowId:number}): value is SourceRef {
  return (STAGING_PROSPECT_TABLES as readonly number[]).includes(value.tableId) && Number.isSafeInteger(value.rowId) && value.rowId > 0 && value.rowId <= 999999999999999;
}
export type StagingCandidate = CompanyCandidate & { tableId:StagingTableId; phoneVerified:boolean;contactEmails?:readonly string[] };
export type StagingSnapshot = Omit<CompanySnapshot,"candidates"> & {
  coverageVersion:2; tables:readonly StagingTableId[]; candidates:readonly StagingCandidate[];
};
export type StagingMatch =
  | {status:"pending";reason:string}
  | {status:"not_matched";candidates:SourceRef[]}
  | {status:"review_required";reason:string;candidates:SourceRef[]}
  | {status:"linked";method:"company_phone"|"company_phone_city";ref:SourceRef};
/** Collect every required source before selection; never prefer the first table.
 * Temporary ordinals adapt the existing pure matcher; they are never persisted or
 * returned. All external/persistent references retain the actual table and row. */
export function matchStagingCompany(input:CompanyMatchInput,snapshot:StagingSnapshot,now=Date.now()):StagingMatch {
  const rows=snapshot.candidates;
  if(snapshot.coverageVersion!==2||snapshot.tables.length!==STAGING_PROSPECT_TABLES.length||
    new Set(snapshot.tables).size!==snapshot.tables.length||STAGING_PROSPECT_TABLES.some(t=>!snapshot.tables.includes(t))||
    rows.some(c=>!validSourceRef({tableId:c.tableId,rowId:c.id}))||new Set(rows.map(c=>sourceRefKey({tableId:c.tableId,rowId:c.id}))).size!==rows.length)
    return {status:"pending",reason:"snapshot_incomplete"};
  const named=rows.filter(c=>normalizeCompanyName(c.name)===normalizeCompanyName(input.companyName));
  // Unverified phone evidence cannot eliminate a competing same-name company.
  const unknown=named.some(c=>!c.phoneVerified);
  const result=matchBaserowCompany(input,{...snapshot,candidates:rows.map((c,i)=>({...c,id:i+1,phones:c.phoneVerified?c.phones:[]}))},snapshot.scope,now);
  if(result.status==="pending")return result;
  const refs=(indices:readonly number[])=>indices.map(i=>({tableId:rows[i-1]!.tableId,rowId:rows[i-1]!.id}));
  if(result.status==="linked")return unknown?{status:"review_required",reason:"unverified_company_phone",candidates:named.map(c=>({tableId:c.tableId,rowId:c.id}))}:
    {status:"linked",method:result.method as "company_phone"|"company_phone_city",ref:refs([result.candidateId])[0]!};
  if(result.status==="not_matched")return {status:"not_matched",candidates:[]};
  return {status:"review_required",reason:unknown?"unverified_company_phone":result.reason,candidates:refs(result.candidateIds)};
}
