import { afterEach, beforeEach, expect, test, vi } from "vitest";
const state=vi.hoisted(()=>({ended:false,events:[] as string[],resolveSignals:undefined as undefined|((r:unknown)=>void),
  resolveProvider:undefined as undefined|((r:{ok:boolean;error?:string})=>void),close:vi.fn()}));
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}));
vi.mock("@/lib/auth/access",()=>({getAccessState:async()=>({kind:"allowed",viewer:{userId:"host",email:"qa@example.com"},membership:{orgId:"org",role:"team_member"}})}));
vi.mock("@/lib/daily/lifecycle",()=>({closeSelectedDailyMeeting:state.close}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({from:(table:string)=>{
  const q={select:()=>q,eq:()=>q,is:()=>q,update:()=>q,
    single:async()=>({data:{id:"123e4567-e89b-42d3-a456-426614174001",org_id:"org",host_id:"host",meeting_type:"team_meeting",status:state.ended?"ended":"active",ended_at:state.ended?new Date().toISOString():null},error:null}),
    maybeSingle:async()=>{state.events.push("end-committed");state.ended=true;return{data:{id:"qa"},error:null};},
    then:(resolve:(value:unknown)=>unknown)=>{
      if(table!=="call_signals")return Promise.resolve({data:[],error:null}).then(resolve);
      state.events.push("notification-read");return new Promise(r=>{state.resolveSignals=r;}).then(resolve);
    }};return q;
}})}));
import { endMeeting } from "@/lib/meetings/actions";
const id="123e4567-e89b-42d3-a456-426614174001";
beforeEach(()=>{
  state.ended=false;state.events=[];state.resolveSignals=undefined;state.resolveProvider=undefined;
  state.close.mockReset().mockImplementation(()=>{state.events.push("provider-started");return new Promise(resolve=>{state.resolveProvider=resolve;});});
});
afterEach(()=>vi.restoreAllMocks());

test("End commits before notification reads and starts provider closure alongside those reads",async()=>{
  const pending=endMeeting(id);
  await vi.waitFor(()=>expect(state.events).toEqual(["end-committed","provider-started","notification-read"]));
  expect(state.ended).toBe(true);
  let finished=false;void pending.then(()=>{finished=true;});
  state.resolveSignals?.({data:[],error:null});await Promise.resolve();expect(finished).toBe(false);
  state.resolveProvider?.({ok:true});expect(await pending).toEqual({ok:true});
});

test("an authoritative End remains ended when parallel provider cleanup needs retry",async()=>{
  const pending=endMeeting(id);
  await vi.waitFor(()=>expect(state.resolveSignals).toBeTypeOf("function"));
  state.resolveProvider?.({ok:false,error:"Audio closure pending."});state.resolveSignals?.({data:[],error:null});
  expect(await pending).toEqual({ok:false,error:"Audio closure pending."});expect(state.ended).toBe(true);
});
