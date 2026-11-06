"use client";
import { useEffect,useRef,useState,useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { refreshCompanyResearch,getCompanyResearch,saveCompanyCorrection } from "@/lib/baserow/actions";
import { COMPANY_FIELD_LABELS,safeCompanyWebsite,type CompanyCandidatePreview,type CompanyResearchView } from "@/lib/baserow/display";
import type { CompanyField } from "@/lib/baserow/model";
const control="rounded-[var(--radius-control)] border-2 border-border bg-surface px-4 py-2 text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50";
const statusLabel=(value:string)=>value.replace(/_/g," ");
const subscribeToLocale=()=>()=>{};
const browserSnapshot=()=>true;
const serverSnapshot=()=>false;
function ResearchTime({value}:{value:string}) {
  const localized=useSyncExternalStore(subscribeToLocale,browserSnapshot,serverSnapshot);
  // Hydrate the server's stable timestamp before applying this browser's locale/time zone.
  return <time dateTime={value}>{localized?new Date(value).toLocaleString():value}</time>;
}
export function CompanyResearchPanel({clientId,view}:{clientId:string;view:CompanyResearchView}) {
  return <ResearchEditor key={`${clientId}:${view.tableId??847}:${view.revision}:${view.lastSyncedAt}:${view.profileStatus}:${view.profileAttemptedAt}`} clientId={clientId} view={view}/>;
}
function ResearchEditor({clientId,view:initialView}:{clientId:string;view:CompanyResearchView}) {
  const router=useRouter(),lock=useRef(false);
  const [view,setView]=useState(initialView);
  const [monitor,setMonitor]=useState<{tableId?:number;rowId:number;revision:number;deadline:number}|null>(()=>initialView.canManage&&initialView.rowId&&initialView.profileStatus==="pending"?
    {tableId:initialView.tableId??847,rowId:initialView.rowId,revision:initialView.revision,deadline:Date.now()+120000}:null);
  const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState<string|null>(null),[message,setMessage]=useState<string|null>(null);
  const [searchOpen,setSearchOpen]=useState(false),[query,setQuery]=useState(view.bookingCompanyName??view.fields.company_name??""),[candidates,setCandidates]=useState<CompanyCandidatePreview[]|null>(null),[total,setTotal]=useState(0);
  const [selected,setSelected]=useState<CompanyCandidatePreview|null>(null),[replace,setReplace]=useState(false);
  const [verification,setVerification]=useState({companyPhone:view.verification?.companyPhone??"",companyCity:view.verification?.companyCity??"",companyRegion:view.verification?.companyRegion??"",companyCountry:view.verification?.companyCountry??""});
  const [field,setField]=useState<CompanyField>("company_name"),[value,setValue]=useState(view.fields.company_name??"");
  const pending=Boolean(busy)||monitor!==null,refreshing=monitor!==null||busy==="Refreshing company information…";
  useEffect(()=>{
    if(!monitor)return;
    let active=true,timer:ReturnType<typeof setTimeout>;
    const check=async()=>{
      if(Date.now()>=monitor.deadline){if(active){setMonitor(null);setMessage("Company details updated. The profile is still processing; its latest status will appear when you reopen or reload this page.");}return;}
      if(document.visibilityState==="hidden"){timer=setTimeout(()=>void check(),5000);return;}
      try{
        const next=await getCompanyResearch(clientId);if(!active)return;
        if(!next||!next.canManage||next.rowId!==monitor.rowId||(next.tableId??847)!==(monitor.tableId??847)||next.revision!==monitor.revision){
          setMonitor(null);setError("Company details or your access changed. Reload before refreshing again.");return;
        }
        setView(next);
        if(next.profileStatus!=="pending"){
          setMonitor(null);
          if(next.profileStatus==="current")setMessage("Company details and profile refreshed. Your corrections were kept.");
          else setError("Company details updated, but the profile could not be refreshed. Saved information was retained. Click Refresh to retry.");
          return;
        }
        timer=setTimeout(()=>void check(),5000);
      }catch{if(active){setMonitor(null);setError("Company details updated, but the profile status could not be checked. Reload to see the latest result.");}}
    };
    timer=setTimeout(()=>void check(),5000);
    return()=>{active=false;clearTimeout(timer);};
  },[clientId,monitor]);
  async function perform(label:string,work:()=>Promise<void>){
    if(lock.current)return;lock.current=true;setBusy(label);setError(null);setMessage(null);
    try{await work();}catch{setError("The request could not finish. Reload and try again.");}
    finally{lock.current=false;setBusy(null);}
  }
  const refresh=()=>perform("Refreshing company information…",async()=>{
    const options={...(searchOpen||view.bookingReviewRequired||!view.rowId?{search:query,...Object.fromEntries(Object.entries(verification).map(([k,v])=>[k,v.trim()||null]))}:{}),...(selected?{rowId:selected.rowId,...(selected.tableId?{tableId:selected.tableId}:{}),confirmReplace:replace}:{})};
    const result=await refreshCompanyResearch(clientId,view.revision,options);
    if(!result.ok){setError(result.error);return;}
    const data=result.data;setView(data.view);setValue(data.view.fields[field]??"");
    if(data.state==="review_required"||data.state==="not_matched"){
      setSearchOpen(true);setSelected(null);setCandidates(data.candidates??[]);setTotal(data.total??0);setMessage(data.message);return;
    }
    setSearchOpen(false);setSelected(null);setCandidates(null);
    if(data.state==="partial"){setError(data.message);return;}
    setMessage(data.message);
    if(data.state==="pending"&&data.view.rowId)setMonitor({tableId:data.view.tableId??847,rowId:data.view.rowId,revision:data.view.revision,deadline:Date.now()+120000});
  });
  const correction=(clear:boolean)=>perform(clear?"Restoring the Baserow value…":"Saving your correction…",async()=>{
    const result=await saveCompanyCorrection(clientId,field,clear?null:value,clear,view.revision);
    if(!result.ok){setError(result.error);return;}setMessage(clear?"Baserow value restored.":"Correction saved. Refreshing will keep your value.");router.refresh();
  });
  const website=safeCompanyWebsite(view.fields.website_url),hasOverride=Object.hasOwn(view.overrides,field);
  const replacing=Boolean(selected&&view.rowId&&(selected.rowId!==view.rowId||(selected.tableId??847)!==(view.tableId??847)));
  return <section aria-labelledby="company-research-heading" className="rounded-[var(--radius-panel)] border-2 border-border bg-surface-raised p-4 sm:p-6 space-y-5" aria-busy={pending}>
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><div className="flex items-center gap-2"><h2 id="company-research-heading" className="text-xl font-bold text-text">Company research</h2>
        <ReadAloudButton textToRead={`Company research. ${view.fields.company_name??"No company selected"}. Match: ${statusLabel(view.matchStatus)}. ${view.fields.about_text??""} ${Object.hasOwn(view.overrides,"profile_summary")?view.fields.profile_summary??"":view.fields.profile_summary??view.preparedSummary??""}`}/></div>
        <p className="text-sm text-muted mt-1">Company information from Baserow. Booking contact details stay above.</p></div>
      <span className="rounded-full border border-border px-3 py-1 text-sm text-text capitalize">{statusLabel(view.matchStatus)}</span>
    </header>
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
      <span>Source: {view.rowId?`Baserow · ${view.sourceName??"RHIE_Companies"} · row ${view.rowId}`:"No company selected"}</span>
      <span>Sync: {view.syncStatus?statusLabel(view.syncStatus):"Not started"}</span>
      <span>Profile: {view.profileStatus?statusLabel(view.profileStatus):"Not available"}</span>
      <span>Last saved: {view.lastSyncedAt?<ResearchTime value={view.lastSyncedAt}/>:"Not yet"}</span>
    </div>
    {view.matchStatus==="review_required"&&<p className="rounded-lg border border-border bg-surface p-3 text-text">A company match needs review. Click Refresh to review the possible matches.</p>}
    {view.bookingReviewRequired&&<p role="status" className="rounded-lg border border-border bg-surface p-3 text-text">The latest booking names a different company. Saved company information is kept. Click Refresh to review and confirm the correct company.</p>}
    {view.syncStatus&&view.syncStatus!=="current"&&<p className="text-sm text-muted">The latest refresh is {statusLabel(view.syncStatus)}. Previously saved information is kept. You can retry Refresh or review the connection.</p>}
    {view.sourceLocationHint&&<p className="text-sm text-muted">Source location label: {view.sourceLocationHint}. This has not been verified as the company city.</p>}
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
      {(Object.entries(COMPANY_FIELD_LABELS) as [CompanyField,string][]).filter(([key])=>!["about_text","profile_summary"].includes(key)).map(([key,label])=><div key={key} className="min-w-0">
        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}{Object.hasOwn(view.overrides,key)&&<span className="ml-2 normal-case font-normal">Your correction</span>}</dt>
        <dd className="mt-1 text-sm text-text break-words">{key==="website_url"&&website?<a href={website} target="_blank" rel="noopener noreferrer" className="underline">{view.fields[key]}</a>:view.fields[key]??"Not provided"}
          {view.fields[key]===""&&<span className="text-muted">Left blank</span>}</dd>
      </div>)}
    </dl>
    {view.researchEmail&&<p className="text-sm text-muted break-words">Research/contact email: {view.researchEmail}. This is not a verified company email.</p>}
    {view.sourcePhone&&<p className="text-sm text-text break-words">Source phone number: {view.sourcePhone}. Personal or business type has not been verified.</p>}
    {(["about_text","profile_summary"] as const).map(key=>view.fields[key]!=null&&<div key={key}><h3 className="font-semibold text-text">{COMPANY_FIELD_LABELS[key]}{Object.hasOwn(view.overrides,key)?" · Your correction":""}</h3><p className="whitespace-pre-wrap break-words text-sm text-text mt-1">{view.fields[key]||"Left blank"}</p></div>)}
    {view.preparedSummary&&!view.fields.profile_summary&& !Object.hasOwn(view.overrides,"profile_summary")&&<div><h3 className="font-semibold text-text">Baserow prepared summary</h3><p className="whitespace-pre-wrap break-words text-sm text-text mt-1">{view.preparedSummary}</p></div>}
    {view.profileSourceKind&&<div className="text-sm text-muted space-y-1"><p>Profile source: {view.profileSourceKind==="baserow"?"Baserow":"Company website"} · {view.profileExcerptKind==="prepared_summary"?"Prepared source summary":"Extractive source summary"}</p>
      {view.profileRetrievedAt&&<p>Source retrieved: <ResearchTime value={view.profileRetrievedAt}/></p>}
      {view.profileSourceUrls?.map(url=>{const safe=safeCompanyWebsite(url);return safe?<a key={safe} href={safe} target="_blank" rel="noopener noreferrer" className="block underline break-words">{safe}</a>:null;})}</div>}
    {refreshing&&<p className="text-sm text-muted">Updating company information and profile. Saved information and your corrections are retained.</p>}
    {view.profileError&&!refreshing&&view.profileStatus!=="pending"&&<p className="text-sm text-muted">The latest profile attempt did not finish. Previously saved text and your corrections are retained. {view.canManage?"Click Refresh to retry.":"Ask an administrator to review the source."}</p>}
    <details className="border-t border-border pt-3"><summary className="cursor-pointer font-semibold text-text">Research contacts ({view.counts.contacts})</summary>
      <ul className="mt-3 space-y-3">{view.contacts.map(c=><li key={c.id} className="text-sm text-text break-words"><strong>{c.name||"Unnamed contact"}</strong>{c.title&&` · ${c.title}`}<p>{[c.email,c.phone].filter(Boolean).join(" · ")}</p>{c.suppressed&&<p className="font-semibold">Do not contact</p>}</li>)}</ul>
      {!view.contacts.length&&<p className="text-sm text-muted mt-2">No linked contacts saved.</p>}</details>
    <details className="border-t border-border pt-3"><summary className="cursor-pointer font-semibold text-text">Outreach history ({view.counts.outreach})</summary>
      <ul className="mt-3 space-y-3">{view.outreach.map(o=><li key={o.id} className="text-sm text-text break-words"><strong>{o.offer||"Offer not provided"}</strong><p>Sequence: {o.sequence||"Not provided"}</p><p>{[o.status,o.sendStatus,o.sentAt].filter(Boolean).join(" · ")}</p>{o.route&&<p>Offer route: {o.route}</p>}</li>)}</ul>
      {!view.outreach.length&&<p className="text-sm text-muted mt-2">No linked outreach saved.</p>}</details>
    <details className="border-t border-border pt-3"><summary className="cursor-pointer font-semibold text-text">Research activity ({view.counts.activities})</summary>
      <ul className="mt-3 space-y-3">{view.activities.map(a=><li key={a.id} className="text-sm text-text break-words"><strong>{a.type||"Research activity"}</strong>{a.date&&` · ${a.date}`}<p className="whitespace-pre-wrap">{a.description}</p></li>)}</ul>
      {!view.activities.length&&<p className="text-sm text-muted mt-2">No linked research activity saved.</p>}</details>
    {view.truncated&&<p className="text-sm text-muted">Showing the first 50 entries in each section. The saved totals are shown above.</p>}
    {!!view.evidence?.length&&<details className="border-t border-border pt-3"><summary className="cursor-pointer font-semibold text-text">Other linked research ({view.evidence.length})</summary>
      <p className="text-sm text-muted mt-2">Source service, opportunity and reply context. These records do not verify company identity.</p>
      <ul className="mt-3 space-y-3">{view.evidence.map(e=><li key={`${e.tableId}:${e.rowId}`} className="text-sm text-text break-words"><strong>{e.title||"Title not provided"}</strong><p className="text-muted">{e.tableId===848?"RHIE_Services":e.tableId===851?"RHIE_AI_Opportunities":"RHIE_Reply_Events"} · Row {e.rowId}</p>{e.status&&<p>{e.status}</p>}{e.date&&<p>{e.date}</p>}{e.summary&&<p className="whitespace-pre-wrap">{e.summary}</p>}{safeCompanyWebsite(e.url)&&<a href={safeCompanyWebsite(e.url)!} target="_blank" rel="noopener noreferrer" className="underline">Open source link</a>}</li>)}</ul>
    </details>}
    {view.evidenceTruncated&&<p className="text-sm text-muted">Linked research is limited to 100 entries. Additional source history is available in Baserow.</p>}
    {view.canManage&&<>
      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <button className={control} disabled={pending||replacing&&!replace} onClick={()=>void refresh()}>{refreshing?"Refreshing…":"Refresh"}</button>
      </div>
      {!!view.rowId&&!view.bookingReviewRequired&&<details open={searchOpen} onToggle={e=>{if(!pending)setSearchOpen(e.currentTarget.open);}}>
        <summary className="cursor-pointer text-sm text-muted">Review company match</summary>
        <p className="text-sm text-muted mt-2">Review a different company by name, then click Refresh. A replacement requires confirmation.</p>
      </details>}
      {(searchOpen||!view.rowId||view.bookingReviewRequired)&&<div className="rounded-lg border border-border bg-surface p-4 space-y-3">
        <form onSubmit={e=>{e.preventDefault();if(!pending&&(!replacing||replace))void refresh();}}>
          <label htmlFor="company-search" className="block text-sm font-semibold text-text mb-2">Company name</label>
          <input id="company-search" className={`${control} w-full min-w-0`} minLength={2} maxLength={300} required value={query} onChange={e=>{setQuery(e.target.value);setSelected(null);setCandidates(null);setVerification({companyPhone:"",companyCity:"",companyRegion:"",companyCountry:""});}} disabled={pending}/>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            {([['companyPhone','Company business phone'],['companyCity','Company city'],['companyRegion','Company state / region'],['companyCountry','Company country code']] as const).map(([key,label])=><label key={key} className="block text-sm text-text">{label}<input className={`${control} w-full mt-1`} value={verification[key]} disabled={pending} maxLength={key==='companyPhone'?100:key==='companyCountry'?2:300} autoComplete="off" onChange={e=>{setVerification({...verification,[key]:e.target.value});setSelected(null);}}/></label>)}
          </div>
          <p className="text-sm text-muted mt-2">Use the company&apos;s business phone, including its country code. City and region help distinguish shared names or phones. Leave unknown details blank; you can review and select the company manually.</p>
        </form>
        {candidates&&<p role="status" className="text-sm text-muted">{total===0?"No companies found. Try another name.":`${total} possible ${total===1?"match":"matches"}.${total>20?" Showing the first 20; narrow the name to see others.":""}`}</p>}
        {!!candidates?.length&&<fieldset disabled={pending} className="space-y-2"><legend className="text-sm font-semibold text-text mb-2">Review and select the correct company</legend>{candidates.map(c=><label key={`${c.tableId??847}:${c.rowId}`} className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer"><input type="radio" name="company-candidate" className="mt-1" checked={selected?.rowId===c.rowId&&(selected?.tableId??847)===(c.tableId??847)} onChange={()=>{setSelected(c);setReplace(false);}}/><span className="min-w-0 break-words text-sm text-text"><strong>{c.name}</strong><span className="block text-muted">{c.sourceName??"RHIE_Companies"} · Row {c.rowId} · {c.phone||"Phone not provided"} · {[c.city,c.region,c.country].filter(Boolean).join(", ")||"Location not provided"}</span></span></label>)}</fieldset>}
        {selected&&<div className="space-y-3">{replacing&&<label className="flex gap-2 text-sm text-text"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)} disabled={pending}/><span>Replace the saved company ({view.sourceName??"RHIE_Companies"}, row {view.rowId}) with {selected.name} ({selected.sourceName??"RHIE_Companies"}, row {selected.rowId}). Existing booking history and my corrections will be kept.</span></label>}
          <p className="text-sm text-muted">Click Refresh to use the selected company and update its details and profile.</p></div>}
      </div>}
      {view.revision>0&&<details className="border-t border-border pt-3"><summary className="cursor-pointer font-semibold text-text">Correct company information</summary>
        <form className="space-y-3 mt-3" onSubmit={e=>{e.preventDefault();void correction(false);}}>
          <label htmlFor="company-correction-field" className="block text-sm text-text">Field to correct</label>
          <select id="company-correction-field" className={`${control} w-full`} value={field} disabled={pending} onChange={e=>{const next=e.target.value as CompanyField;setField(next);setValue(view.fields[next]??"");}}>
            {Object.entries(COMPANY_FIELD_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
          <p className="text-sm text-muted whitespace-pre-wrap break-words">Baserow value: {view.imported[field]??"Not provided"}</p>
          {hasOverride&&<p className="text-sm text-text">Your saved correction is protected from refresh.</p>}
          <label htmlFor="company-correction-value" className="block text-sm text-text">Your value (leave empty to keep it blank)</label>
          <textarea id="company-correction-value" rows={3} className={`${control} w-full`} value={value} disabled={pending} maxLength={field==="about_text"||field==="profile_summary"?20000:field==="website_url"?2048:field==="company_email"?320:field==="company_phone"||field==="country"?100:300} onChange={e=>setValue(e.target.value)}/>
          <div className="flex flex-wrap gap-2"><button className={control} disabled={pending}>Save correction</button>{hasOverride&&<button type="button" className={control} disabled={pending} onClick={()=>void correction(true)}>Use Baserow value</button>}</div>
        </form></details>}
    </>}
    <div aria-live="polite">{busy&&<p role="status" className="text-sm text-muted">{busy}</p>}{message&&<p role="status" className="text-sm text-text">{message}</p>}</div>
    {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
  </section>;
}
