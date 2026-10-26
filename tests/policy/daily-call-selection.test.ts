import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
const retire = vi.hoisted(() => vi.fn());
vi.mock("@/lib/daily/rooms", async original => ({ ...await original<typeof import("@/lib/daily/rooms")>(), retireDailyRoom: retire }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db() }));
import { dailyMemberMeetingSelected, dailyQaCallPair, dailyQaCallWorkIds } from "@/lib/daily/selection";
import { closeSelectedDailyMeeting } from "@/lib/daily/lifecycle";
const org="a0000000-0000-4000-8000-000000000001",foreign="a0000000-0000-4000-8000-000000000002";
const mike="b0000000-0000-4000-8000-000000000001",rommel="b0000000-0000-4000-8000-000000000002",other="b0000000-0000-4000-8000-000000000003";
const id="c0000000-0000-4000-8000-000000000001";
let meeting:Record<string,unknown>|null,signal:Record<string,unknown>|null;
let failed=false,rooms:{meeting_id:string;org_id?:string}[]=[];
const reads=vi.fn();
function db(){return {from:(table:string)=>{
  reads(table);const q={select:()=>q,eq:()=>q,neq:()=>q,in:()=>q,limit:()=>q,
    maybeSingle:async()=>({data:table==="meetings"?meeting:table==="daily_meeting_rooms"?rooms[0]??null:signal,error:failed?{}:null}),
    then:(resolve:(value:unknown)=>unknown)=>Promise.resolve({data:rooms,error:failed?{}:null}).then(resolve)};return q;
}} as unknown as SupabaseClient;}
beforeEach(()=>{
  vi.stubEnv("DAILY_BACKEND_ORG_ID",org);vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_QA_CALL_USER_IDS",`${mike},${rommel}`);
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","false");
  meeting={id,org_id:org,meeting_type:"call",host_id:mike};signal={meeting_id:id,caller_id:mike,callee_id:rommel};failed=false;rooms=[];reads.mockClear();retire.mockReset().mockResolvedValue(undefined);
});
test.each(["call","instant","team_meeting"])("normal rollout selects new %s IDs without a QA pair or meeting allowlist",async type=>{
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");vi.stubEnv("DAILY_QA_CALL_USER_IDS","");
  meeting!.meeting_type=type;signal=null;
  expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(true);
  expect(await closeSelectedDailyMeeting(org,id)).toEqual({ok:true});expect(retire).toHaveBeenCalledTimes(1);
});
test("normal rollout excludes appointments and foreign organizations",async()=>{
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");meeting!.meeting_type="client";
  expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);
  expect(await dailyMemberMeetingSelected(db(),foreign,id)).toBe(false);
});

test("an assigned client uses Daily even after retirement and foreign metadata cannot select it",async()=>{
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");meeting!.meeting_type="client";
  rooms=[{meeting_id:id,org_id:org}];expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(true);
  rooms=[{meeting_id:id,org_id:foreign}];expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);
});

test("normal selection reuses a freshly authorized server meeting without another database read",async()=>{
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  expect(await dailyMemberMeetingSelected(db(),org,id,{id,org_id:org,meeting_type:"team_meeting",host_id:mike})).toBe(true);
  expect(reads).not.toHaveBeenCalled();
  expect(await dailyMemberMeetingSelected(db(),org,id,{id:other,org_id:org,meeting_type:"call",host_id:mike})).toBe(false);
  expect(await dailyMemberMeetingSelected(db(),org,id,{id,org_id:foreign,meeting_type:"call",host_id:mike})).toBe(false);
});
afterEach(()=>vi.unstubAllEnvs());
test("both call directions choose Daily using stored caller/callee identity",async()=>{
  expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(true);
  meeting!.host_id=rommel;signal={meeting_id:id,caller_id:rommel,callee_id:mike};
  expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(true);
});
test("empty scope and another organization never query or select calls",async()=>{
  expect(await dailyMemberMeetingSelected(db(),foreign,id)).toBe(false);expect(reads).not.toHaveBeenCalled();
  vi.stubEnv("DAILY_QA_CALL_USER_IDS","");expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);expect(reads).not.toHaveBeenCalled();
});
test.each([`${mike}`,`${mike},${mike}`,`${mike},bad`,`${mike},${rommel},${other}`])("malformed pair fails closed (%s)",async pair=>{
  vi.stubEnv("DAILY_QA_CALL_USER_IDS",pair);expect(()=>dailyQaCallPair(org)).toThrow();expect(reads).not.toHaveBeenCalled();
});
test.each(["instant","team_meeting","client"])("pair selection does not enable %s meetings",async type=>{
  meeting!.meeting_type=type;expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);
});
test("a third person, self-call, wrong meeting or inconsistent host is excluded",async()=>{
  for(const change of [{callee_id:other},{callee_id:mike},{meeting_id:other},{caller_id:rommel}]){
    signal={meeting_id:id,caller_id:mike,callee_id:rommel,...change};expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);
  }
  signal=null;expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);
  meeting=null;expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(false);
});
test("database failure throws instead of falling back to another provider",async()=>{
  failed=true;await expect(dailyMemberMeetingSelected(db(),org,id)).rejects.toHaveProperty("code","database");
});
test("the explicit meeting allowlist still works without call lookup",async()=>{
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS",id);expect(await dailyMemberMeetingSelected(db(),org,id)).toBe(true);expect(reads).not.toHaveBeenCalled();
});
test("authorized call End retires a dynamically selected room and preserves failure reporting",async()=>{
  expect(await closeSelectedDailyMeeting(org,id)).toEqual({ok:true});expect(retire).toHaveBeenCalledWith(expect.anything(),org,id);
  retire.mockRejectedValue(new Error("private provider response"));expect(await closeSelectedDailyMeeting(org,id)).toMatchObject({ok:false,error:expect.stringContaining("closure is still pending")});
});
test("unselected calls do not invoke retirement",async()=>{
  signal!.callee_id=other;expect(await closeSelectedDailyMeeting(org,id)).toEqual({ok:true});expect(retire).not.toHaveBeenCalled();
});
test("worker rechecks saved room identities and rejects unbounded backlogs",async()=>{
  rooms=[{meeting_id:id}];expect(await dailyQaCallWorkIds(db(),org)).toEqual([id]);
  signal!.callee_id=other;expect(await dailyQaCallWorkIds(db(),org)).toEqual([]);
  rooms=Array.from({length:21},(_,i)=>({meeting_id:`c0000000-0000-4000-8000-${String(i).padStart(12,"0")}`}));
  await expect(dailyQaCallWorkIds(db(),org)).rejects.toHaveProperty("code","configuration");
});
