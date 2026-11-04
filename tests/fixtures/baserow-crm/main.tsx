import React from "react";
import { createRoot } from "react-dom/client";
import "../../../app/globals.css";
import { CompanyResearchPanel } from "@/components/clients/CompanyResearchPanel";
import { ReadAloudProvider } from "@/components/accessibility/ReadAloud";
import { companyImportFields } from "@/lib/baserow/model";
import type { CompanyResearchView } from "@/lib/baserow/display";
import {configureFixture} from "./actions";
const fields=companyImportFields({imported_company_name:"Example Plumbing LLC",imported_company_phone:"+12125550123",imported_research_email:"research@example.test",imported_owner_first_name:"Alex",imported_owner_last_name:"Rivera",imported_city:"New York",imported_region:"NY",imported_country:"US",imported_website_url:"https://example.test",imported_about_text:null,profile_summary:null});
const view:CompanyResearchView={revision:3,rowId:54,matchStatus:"review_required",syncStatus:"current",profileStatus:"current",lastSyncedAt:"2026-10-29T15:00:00Z",canManage:new URLSearchParams(location.search).get("readonly")!=="true",
  bookingReviewRequired:new URLSearchParams(location.search).get("conflict")==="true",
  profileRefreshEnabled:true,profileSourceKind:"website",profileExcerptKind:"source_excerpt",profileSourceUrls:["https://example.test/about"],profileRetrievedAt:"2026-10-30T00:00:00Z",profileAttemptedAt:"2026-10-30T00:00:00Z",
  fields:{...fields,city:"Brooklyn",profile_summary:"Example Plumbing serves homes and commercial properties with plumbing repairs, maintenance and installation support. This text is an example website source excerpt."},imported:fields,overrides:{city:"Brooklyn"},researchEmail:"research@example.test",preparedSummary:null,
  contacts:[{id:17,name:"Alex Rivera",title:"Owner",email:"alex@example.test",phone:null,suppressed:false}],
  outreach:[{id:9,offer:"AI answering service",sequence:"Initial outreach",route:"AI_ANSWERING",status:"Sent",sentAt:"2026-10-28",sendStatus:"Delivered"}],
  activities:[{id:21,type:"Research",date:"2026-10-28",description:"Company website reviewed."}],counts:{contacts:1,outreach:1,activities:1},truncated:false};
configureFixture(view);
createRoot(document.getElementById("root")!).render(<ReadAloudProvider canReadAloud={true}><main className="max-w-4xl mx-auto px-4 py-8"><p className="text-sm text-muted mb-4">Local test fixture · example records · source transport mocked</p><CompanyResearchPanel clientId="b0000000-0000-4000-8000-000000000001" view={view}/></main></ReadAloudProvider>);
