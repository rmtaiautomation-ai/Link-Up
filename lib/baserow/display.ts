import type { CompanyIdentifiers } from "@/lib/calcom/company";
import type { CompanyFields, CompanyOverrides } from "./model";
import type {SourceEvidence} from "./staging";
export type CompanyCandidatePreview={tableId?:number;sourceName?:string;rowId:number;name:string;phone:string|null;country:string|null;city?:string|null;region?:string|null};
export type CompanyResearchView={revision:number;rowId:number|null;matchStatus:string;syncStatus:string|null;profileStatus:string|null;
  tableId?:number;sourceName?:string;sourceLocationHint?:string|null;
  sourcePhone?:string|null;
  evidence?:SourceEvidence[];evidenceTruncated?:boolean;
  bookingCompanyName?:string|null;verification?:CompanyIdentifiers;
  bookingReviewRequired?:boolean;
  profileRefreshEnabled?:boolean;profileSourceKind?:"baserow"|"website"|null;profileExcerptKind?:"prepared_summary"|"source_excerpt"|null;
  profileSourceUrls?:string[];profileRetrievedAt?:string|null;profileAttemptedAt?:string|null;profileError?:string|null;
  lastSyncedAt:string|null;canManage:boolean;fields:CompanyFields;imported:CompanyFields;overrides:CompanyOverrides;
  researchEmail:string|null;preparedSummary:string|null;contacts:{id:number;name:string;title:string|null;email:string|null;phone:string|null;suppressed:boolean}[];
  outreach:{id:number;offer:string|null;sequence:string|null;status:string|null;route:string|null;sentAt:string|null;sendStatus:string|null}[];
  activities:{id:number;date:string|null;type:string|null;description:string|null}[];counts:{contacts:number;outreach:number;activities:number};truncated:boolean};
export type ResearchResult<T>={ok:true;data:T}|{ok:false;error:string};
export type CompanyRefreshData={state:"pending"|"complete"|"partial"|"review_required"|"not_matched";
  view:CompanyResearchView;message:string;candidates?:CompanyCandidatePreview[];total?:number};
export const COMPANY_FIELD_LABELS={company_name:"Company name",company_phone:"Company phone",company_email:"Company email",owner_first_name:"Owner first name",
  owner_last_name:"Owner last name",city:"City",region:"State / region",country:"Country",website_url:"Website",about_text:"About the company",profile_summary:"Company profile"} as const;
export function safeCompanyWebsite(value:string|null):string|null {
  try{if(!value)return null;const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
