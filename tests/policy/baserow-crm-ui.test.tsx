// @vitest-environment jsdom
import React from "react";
import { act,cleanup,fireEvent,render,screen,waitFor } from "@testing-library/react";
import { afterEach,beforeEach,expect,test,vi } from "vitest";
const mocks=vi.hoisted(()=>({combined:vi.fn(),status:vi.fn(),correct:vi.fn(),refresh:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:mocks.refresh})}));
vi.mock("@/lib/baserow/actions",()=>({refreshCompanyResearch:mocks.combined,getCompanyResearch:mocks.status,saveCompanyCorrection:mocks.correct}));
vi.mock("@/components/accessibility/ReadAloud",()=>({ReadAloudButton:({textToRead}:{textToRead:string})=><button aria-label="Read company research" data-text={textToRead}>Read aloud</button>}));
import { CompanyResearchPanel } from "@/components/clients/CompanyResearchPanel";
import { safeCompanyWebsite,type CompanyResearchView } from "@/lib/baserow/display";
import { companyImportFields } from "@/lib/baserow/model";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
const fields=companyImportFields({imported_company_name:"Example Plumbing LLC",imported_company_phone:"+12125550123",imported_research_email:"mixed@example.test",imported_owner_first_name:null,imported_owner_last_name:null,
  imported_city:"Source city",imported_region:"NY",imported_country:"US",imported_website_url:"https://example.test",imported_about_text:null,profile_summary:null});
const view:CompanyResearchView={revision:1,rowId:54,matchStatus:"linked",syncStatus:"current",profileStatus:"current",profileRefreshEnabled:true,lastSyncedAt:"2026-10-29T12:00:00Z",canManage:true,
  fields:{...fields,city:"Corrected city"},imported:fields,overrides:{city:"Corrected city"},researchEmail:"mixed@example.test",preparedSummary:"Prepared source summary",contacts:[],outreach:[],activities:[],counts:{contacts:0,outreach:0,activities:0},truncated:false};
beforeEach(()=>{vi.clearAllMocks();mocks.combined.mockResolvedValue({ok:true,data:{state:"complete",view:{...view,revision:2},message:"Company details and profile refreshed. Your corrections were kept."}});
  mocks.status.mockResolvedValue({...view,revision:2});mocks.correct.mockResolvedValue({ok:true,data:null});});
afterEach(()=>{cleanup();vi.useRealTimers();});

test("research timestamps hydrate without relying on the server locale or time zone",async()=>{
  const time=vi.spyOn(Date.prototype,"toLocaleString").mockReturnValue("server zone");
  const props={clientId:"client",view:{...view,profileRetrievedAt:"2026-10-30T00:00:00Z"}};
  const host=document.createElement("div");document.body.append(host);
  host.innerHTML=renderToString(<CompanyResearchPanel {...props}/>);
  expect(host.textContent).toContain(view.lastSyncedAt);
  expect(host.textContent).not.toContain("server zone");
  time.mockReturnValue("browser zone");const recoverable=vi.fn();let root:ReturnType<typeof hydrateRoot>|undefined;
  try {
    await act(async()=>{root=hydrateRoot(host,<CompanyResearchPanel {...props}/>,{onRecoverableError:recoverable});});
    expect(recoverable).not.toHaveBeenCalled();
    expect(host.textContent).toContain("browser zone");
    expect(host.querySelector("time")?.dateTime).toBe(view.lastSyncedAt);
  } finally {await act(async()=>root?.unmount());host.remove();time.mockRestore();}
});
test("view separates booking context, protected correction, mixed email and prepared profile",()=>{
  render(<CompanyResearchPanel clientId="client" view={view}/>);expect(screen.getByText("Corrected city")).toBeTruthy();
  expect(screen.getByText(/not a verified company email/)).toBeTruthy();expect(screen.getByText("Baserow prepared summary")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Read company research"}).getAttribute("data-text")).toContain("Prepared source summary");
});
test("read-only viewer sees saved information without mutation controls",()=>{
  render(<CompanyResearchPanel clientId="client" view={{...view,canManage:false}}/>);expect(screen.queryByRole("button",{name:"Refresh"})).toBeNull();expect(screen.queryByText("Correct company information")).toBeNull();
});
test("search results require selection and explicit confirmation to replace a linked company",async()=>{
  mocks.combined.mockResolvedValueOnce({ok:true,data:{state:"review_required",view,total:1,candidates:[{rowId:55,name:"Example Plumbing LLC",phone:null,country:"US"}],message:"Select the correct company, then click Refresh."}});
  render(<CompanyResearchPanel clientId="client" view={view}/>);
  const details=screen.getByText("Review company match").closest("details")!;details.open=true;fireEvent(details,new Event("toggle"));
  await screen.findByLabelText("Company name");fireEvent.click(screen.getByRole("button",{name:"Refresh"}));await screen.findByRole("radio");
  fireEvent.click(screen.getByRole("radio"));const refresh=screen.getByRole("button",{name:"Refresh"}) as HTMLButtonElement;expect(refresh.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));expect(refresh.disabled).toBe(false);fireEvent.click(refresh);
  await waitFor(()=>expect(mocks.combined).toHaveBeenLastCalledWith("client",1,expect.objectContaining({search:fields.company_name,rowId:55,confirmReplace:true,companyPhone:null,companyCity:null})));
});
test("refresh pending locks other controls and ignores duplicate clicks",async()=>{
  let done!:(value:unknown)=>void;mocks.combined.mockImplementation(()=>new Promise(resolve=>{done=resolve;}));
  render(<CompanyResearchPanel clientId="client" view={view}/>);const refresh=screen.getByRole("button",{name:"Refresh"});
  fireEvent.click(refresh);fireEvent.click(refresh);expect(mocks.combined).toHaveBeenCalledTimes(1);expect(refresh.hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("status").textContent).toContain("Refreshing");await act(async()=>{done({ok:true,data:{state:"complete",view,message:"Company refreshed."}});});
  expect(screen.getByRole("button",{name:"Refresh"}).hasAttribute("disabled")).toBe(false);
});
test("failure retains saved information and permits retry",async()=>{
  mocks.combined.mockResolvedValueOnce({ok:false,error:"Saved source row missing; previous information retained."});
  render(<CompanyResearchPanel clientId="client" view={view}/>);fireEvent.click(screen.getByRole("button",{name:"Refresh"}));
  expect((await screen.findByRole("alert")).textContent).toContain("previous information retained");expect(screen.getByText("Corrected city")).toBeTruthy();expect(mocks.refresh).not.toHaveBeenCalled();
});
test("empty correction is saved explicitly; clearing restores current source value",async()=>{
  render(<CompanyResearchPanel clientId="client" view={view}/>);
  fireEvent.change(screen.getByLabelText("Field to correct"),{target:{value:"city"}});fireEvent.change(screen.getByLabelText(/Your value/),{target:{value:""}});
  fireEvent.submit(screen.getByRole("button",{name:"Save correction"}).closest("form")!);await waitFor(()=>expect(mocks.correct).toHaveBeenCalledWith("client","city","",false,1));
  fireEvent.click(screen.getByRole("button",{name:"Use Baserow value"}));await waitFor(()=>expect(mocks.correct).toHaveBeenLastCalledWith("client","city",null,true,1));
});
test("fresh server revision replaces old draft and unsafe website is never a link",()=>{
  const component=render(<CompanyResearchPanel clientId="client" view={view}/>);fireEvent.change(screen.getByLabelText(/Your value/),{target:{value:"old draft"}});
  component.rerender(<CompanyResearchPanel clientId="client" view={{...view,revision:2,fields:{...fields,company_name:"Fresh name",website_url:"javascript:alert(1)"}}}/>);
  expect((screen.getByLabelText(/Your value/) as HTMLTextAreaElement).value).toBe("Fresh name");expect(screen.queryByRole("link")).toBeNull();
  expect(safeCompanyWebsite("https://user:password@example.test")).toBeNull();
});
test("source text renders as text and summaries disclose saved collections",()=>{
  render(<CompanyResearchPanel clientId="client" view={{...view,preparedSummary:"<script>untrusted text</script>",contacts:[{id:17,name:"Source Person",email:"contact@example.test",phone:null,title:"Owner",suppressed:true}],counts:{contacts:1,outreach:0,activities:0}}}/>);
  expect(screen.getByText("<script>untrusted text</script>")).toBeTruthy();expect(document.querySelector("script")).toBeNull();expect(screen.getByText("Do not contact")).toBeTruthy();
  expect(screen.getByText("Research contacts (1)").tagName).toBe("SUMMARY");
});
test("one Refresh updates its view and checks pending profile progress automatically",async()=>{
  vi.useFakeTimers();const queued={...view,revision:2,profileStatus:"pending"};
  mocks.combined.mockResolvedValue({ok:true,data:{state:"pending",view:queued,message:"Company details updated. Updating company profile…"}});
  mocks.status.mockResolvedValue({...queued,profileStatus:"current",fields:{...queued.fields,profile_summary:"New sourced summary"},profileSourceKind:"website",profileExcerptKind:"source_excerpt",profileSourceUrls:["https://example.test/about"]});
  render(<CompanyResearchPanel clientId="client" view={{...view,profileError:"old_error"}}/>);
  await act(async()=>{fireEvent.click(screen.getByRole("button",{name:"Refresh"}));});
  expect(screen.getByRole("button",{name:"Refreshing…"}).hasAttribute("disabled")).toBe(true);
  expect(screen.queryByText(/latest profile attempt did not finish/)).toBeNull();expect(screen.queryByRole("button",{name:"Check profile status"})).toBeNull();
  await act(async()=>{await vi.advanceTimersByTimeAsync(5000);});
  expect(mocks.status).toHaveBeenCalledTimes(1);expect(screen.getByText("New sourced summary")).toBeTruthy();expect(screen.getByText(/Profile source: Company website/)).toBeTruthy();
  expect(screen.getByRole("button",{name:"Refresh"}).hasAttribute("disabled")).toBe(false);
});
test("Read Aloud respects an intentionally blank profile correction",()=>{
  render(<CompanyResearchPanel clientId="client" view={{...view,overrides:{profile_summary:null},fields:{...view.fields,profile_summary:null}}}/>);
  expect(screen.getByRole("button",{name:"Read company research"}).getAttribute("data-text")).not.toContain("Prepared source summary");
});
test("a different-company booking is visibly flagged while the existing saved company remains",()=>{
  render(<CompanyResearchPanel clientId="client" view={{...view,bookingReviewRequired:true}}/>);
  expect(screen.getByText(/latest booking names a different company/)).toBeTruthy();expect(screen.getByText("Corrected city")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Refresh"})).toBeTruthy();
});

test("normal company research has one Refresh action and none of the old separate buttons",()=>{
  render(<CompanyResearchPanel clientId="client" view={view}/>);
  expect(screen.getAllByRole("button",{name:"Refresh"})).toHaveLength(1);
  for(const name of ["Find in Baserow","Refresh from Baserow","Refresh Company Profile","Check profile status"])
    expect(screen.queryByRole("button",{name})).toBeNull();
});

test("partial refresh displays the saved new details and a clear profile warning",async()=>{
  mocks.combined.mockResolvedValue({ok:true,data:{state:"partial",view:{...view,revision:2,fields:{...view.fields,website_url:"https://fresh.example.com"}},message:"Company details updated, but the profile refresh could not start."}});
  render(<CompanyResearchPanel clientId="client" view={view}/>);fireEvent.click(screen.getByRole("button",{name:"Refresh"}));
  expect((await screen.findByRole("alert")).textContent).toContain("profile refresh could not start");
  expect(screen.getByRole("link").getAttribute("href")).toBe("https://fresh.example.com/");
});

test("automatic profile checks stop at the bounded deadline without claiming completion",async()=>{
  vi.useFakeTimers();mocks.status.mockResolvedValue({...view,profileStatus:"pending"});
  render(<CompanyResearchPanel clientId="client" view={{...view,profileStatus:"pending"}}/>);
  await act(async()=>{await vi.advanceTimersByTimeAsync(120000);});
  expect(screen.getByText(/profile is still processing/)).toBeTruthy();expect(mocks.status.mock.calls.length).toBeLessThanOrEqual(24);
  const calls=mocks.status.mock.calls.length;await act(async()=>{await vi.advanceTimersByTimeAsync(30000);});expect(mocks.status).toHaveBeenCalledTimes(calls);
});

test("profile polling stops on unmount and does not fetch source data",async()=>{
  vi.useFakeTimers();const component=render(<CompanyResearchPanel clientId="client" view={{...view,profileStatus:"pending"}}/>);component.unmount();
  await act(async()=>{await vi.advanceTimersByTimeAsync(10000);});expect(mocks.status).not.toHaveBeenCalled();expect(mocks.combined).not.toHaveBeenCalled();
});

test("verification inputs use booking evidence rather than source or manually corrected location",async()=>{
 render(<CompanyResearchPanel clientId="client" view={{...view,rowId:null,matchStatus:"not_matched",verification:{companyPhone:"+12125550123",companyCity:"Booking city"}}}/>);
 expect((screen.getByLabelText("Company business phone") as HTMLInputElement).value).toBe("+12125550123");
 expect((screen.getByLabelText("Company city") as HTMLInputElement).value).toBe("Booking city");
 expect((screen.getByLabelText("Company state / region") as HTMLInputElement).value).toBe("");
 fireEvent.click(screen.getByRole("button",{name:"Refresh"}));
 await waitFor(()=>expect(mocks.combined).toHaveBeenCalledWith("client",1,expect.objectContaining({companyPhone:"+12125550123",companyCity:"Booking city",companyRegion:null,companyCountry:null})));
});

test("changing the searched company clears previous company verification defaults",()=>{
 render(<CompanyResearchPanel clientId="client" view={{...view,rowId:null,verification:{companyPhone:"+12125550123",companyCity:"Old company city"}}}/>);
 fireEvent.change(screen.getByLabelText("Company name"),{target:{value:"Different company"}});
 expect((screen.getByLabelText("Company business phone") as HTMLInputElement).value).toBe("");
 expect((screen.getByLabelText("Company city") as HTMLInputElement).value).toBe("");
 expect(screen.getAllByRole("button",{name:"Refresh"})).toHaveLength(1);
});
