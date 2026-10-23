import { afterEach, beforeEach, expect, test, vi } from "vitest";
const state=vi.hoisted(()=>({tasks:[] as (()=>Promise<void>)[], member:true, removed:false, failure:false,
  meeting:null as null|{id:string;org_id:string;host_id:string;meeting_type:string}, ensure:vi.fn(),retire:vi.fn()}));
vi.mock("next/server",()=>({after:(callback:()=>Promise<void>)=>{state.tasks.push(callback);}}));
vi.mock("@/lib/daily/rooms",async original=>({...await original<typeof import("@/lib/daily/rooms")>(),ensureDailyRoom:state.ensure,retireDailyRoom:state.retire}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({trusted:"admin"})}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({from:(table:string)=>{
  const q={select:()=>q,eq:()=>q,is:()=>q,maybeSingle:async()=>({error:state.failure?{}:null,
    data:table==="org_members"?(state.member&&!state.removed?{user_id:"host"}:null):state.meeting})};return q;
}})}));
import { scheduleDailyRoomCleanup, scheduleDailyRoomPreparation } from "@/lib/daily/prewarm";
const org="a0000000-0000-4000-8000-000000000001",id="c0000000-0000-4000-8000-000000000001";
beforeEach(()=>{
  vi.stubEnv("DAILY_BACKEND_ORG_ID",org);vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  state.tasks=[];state.member=true;state.removed=false;state.failure=false;state.ensure.mockReset().mockResolvedValue({status:"ready"});
  state.retire.mockReset().mockResolvedValue(undefined);
  state.meeting={id,org_id:org,host_id:"host",meeting_type:"call"};
});
afterEach(()=>vi.unstubAllEnvs());

test.each(["call","team_meeting","instant"])("%s preparation runs after the response and returns no join token",async type=>{
  state.meeting!.meeting_type=type;scheduleDailyRoomPreparation(org,id,"host");
  expect(state.ensure).not.toHaveBeenCalled();expect(state.tasks).toHaveLength(1);
  expect(await state.tasks[0]!()).toBeUndefined();
  expect(state.ensure).toHaveBeenCalledWith({trusted:"admin"},org,id);
});

test("disabled or foreign organization schedules nothing",()=>{
  scheduleDailyRoomPreparation("foreign",id,"host");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","false");
  scheduleDailyRoomPreparation(org,id,"host");expect(state.tasks).toHaveLength(0);
});

test.each(["removed","member","failure","host","org","meeting","client"])("%s mismatch prevents provider work",async mismatch=>{
  if(mismatch==="removed")state.removed=true;if(mismatch==="member")state.member=false;if(mismatch==="failure")state.failure=true;
  if(mismatch==="host")state.meeting!.host_id="other";if(mismatch==="org")state.meeting!.org_id="other";
  if(mismatch==="meeting")state.meeting=null;if(mismatch==="client")state.meeting!.meeting_type="client";
  scheduleDailyRoomPreparation(org,id,"host");await state.tasks[0]!();expect(state.ensure).not.toHaveBeenCalled();
});

test("preparation failure never breaks the successful calling response",async()=>{
  state.ensure.mockRejectedValue(new Error("Private provider details"));scheduleDailyRoomPreparation(org,id,"host");
  await expect(state.tasks[0]!()).resolves.toBeUndefined();
});

test("unanswered-call cleanup rechecks authoritative availability after the response",async()=>{
  scheduleDailyRoomCleanup(org,id);expect(state.retire).not.toHaveBeenCalled();
  await state.tasks[0]!();expect(state.retire).toHaveBeenCalledWith({trusted:"admin"},org,id,{onlyUnavailable:true});
});
