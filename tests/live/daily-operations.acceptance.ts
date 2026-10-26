import { randomUUID } from "node:crypto";
import { mkdirSync,writeFileSync } from "node:fs";
import { afterAll,beforeAll,expect,test,vi } from "vitest";
import { admin } from "../policy/fixtures";
import { ensureDailyRoom,retireDailyRoom } from "@/lib/daily/rooms";
import { DailyApi } from "@/lib/daily/api";

// Explicit bounded production acceptance: one labelled internal QA record/room,
// Mike or Rommel as fixture host, zero media joins/Cal bookings/emails/add-ons.
const meetingId=randomUUID(),runId=meetingId.slice(0,8),org=process.env.CALCOM_ORG_ID!;
let inserted=false,prepared=false;
const evidence:Record<string,unknown>={scope:"Actual hosted minute timer, SQL and Daily room API; one labelled QA meeting, no media joins or outbound invitations",passed:false,mediaJoins:0,providerRooms:1};
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function rpc(name:string){const r=await admin.rpc(name);if(r.error)throw Error(`QA ${name} failed (${r.error.code})`);return r.data;}
async function room(){const r=await admin.from("daily_meeting_rooms").select("*").eq("org_id",org).eq("meeting_id",meetingId).single();if(r.error)throw Error("QA room read failed");return r.data;}
async function afterTick(after:number){
  const until=Date.now()+95_000;
  while(Date.now()<until){
    const state=await rpc("read_daily_lifecycle_schedule_state");
    const health=await rpc("read_daily_lifecycle_dispatch_health") as Array<{requestId:number;dispatchedAt:string;state:string;httpStatus:number;counts:Record<string,number>}>;
    const completed=health.find(r=>Date.parse(r.dispatchedAt)>after&&r.state==="completed"&&r.httpStatus===200);
    if(state.active&&state.lastRunStatus==="succeeded"&&completed)return completed;
    await pause(4000);
  }
  throw Error("A distinct successful scheduled request was not observed before the QA deadline");
}
beforeAll(async()=>{
  if(process.env.DAILY_PHASE8_SCHEDULER_ACCEPTANCE!=="1")throw Error("Explicit DAILY_PHASE8_SCHEDULER_ACCEPTANCE=1 required");
  const schedule=await rpc("read_daily_lifecycle_schedule_state");
  if(!schedule.configured||!schedule.active||schedule.schedule!=="* * * * *")throw Error("Verify active production schedule before this acceptance");
  const profiles=await admin.from("profiles").select("id,full_name").in("full_name",["Mike","Mike Soriano","Rommel Tima"]);
  if(profiles.error)throw Error("Controlled QA host lookup failed");
  let host:string|undefined;
  for(const profile of profiles.data??[]){
    const member=await admin.from("org_members").select("user_id").eq("org_id",org).eq("user_id",profile.id).eq("status","active").is("removed_at",null).maybeSingle();
    if(!member.error&&member.data){host=profile.id;break;}
  }
  if(!host)throw Error("Mike/Rommel active QA host not found; no fixture created");
  vi.stubEnv("DAILY_BACKEND_ORG_ID",org);vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  mkdirSync("test-results/daily-phase8-private",{recursive:true});
  writeFileSync("test-results/daily-phase8-private/scheduler-qa-manifest.json",JSON.stringify({meetingId,org,host,runId}));
  const now=Date.now();
  const created=await admin.from("meetings").insert({id:meetingId,org_id:org,host_id:host,meeting_type:"instant",status:"active",
    title:`RH Phase 8 scheduler QA ${runId}`,room_id:`rh-phase8-scheduler-${meetingId}`,
    starts_at:new Date(now).toISOString(),ends_at:new Date(now+600_000).toISOString()});
  if(created.error)throw Error(`QA meeting insert failed (${created.error.code})`);inserted=true;
  await ensureDailyRoom(admin,org,meetingId);prepared=true;
});
afterAll(async()=>{
  try{
    if(inserted){
      const ended=await admin.from("meetings").update({status:"ended",ended_at:new Date().toISOString()})
        .eq("id",meetingId).eq("org_id",org).eq("room_id",`rh-phase8-scheduler-${meetingId}`).eq("status","active");
      if(ended.error)throw Error("Exact QA closure failed");
      // Fallback only after assertions: never substitute manual cleanup for timer proof.
      await retireDailyRoom(admin,org,meetingId);
      const resource=await room();expect(resource.status).toBe("retired");expect(await new DailyApi().get(resource)).toBeNull();
      evidence.cleanupConfirmed=true;evidence.history="Labelled ended QA meeting and retired provider metadata retained";
    }
  }catch{evidence.cleanupConfirmed=false;throw Error("Exact QA cleanup needs review; use the private manifest");}
  finally{
    vi.unstubAllEnvs();mkdirSync("output/daily-migration/phase8",{recursive:true});
    writeFileSync("output/daily-migration/phase8/scheduler-live-acceptance.json",JSON.stringify({...evidence,prepared,finishedAt:new Date().toISOString()},null,2));
  }
});
test("actual scheduled requests preserve an active QA room and retire it after its app state ends",async()=>{
  const ready=await room();expect((await new DailyApi().get(ready))?.privacy).toBe("private");
  const preserved=await afterTick(Date.now());
  expect((await room()).status).toBe("ready");expect(await new DailyApi().get(ready)).not.toBeNull();
  evidence.activeRoomPreserved={requestId:preserved.requestId,counts:preserved.counts};
  const endAt=new Date();
  const ended=await admin.from("meetings").update({status:"ended",ended_at:endAt.toISOString()})
    .eq("id",meetingId).eq("org_id",org).eq("status","active").is("ended_at",null).select("id").single();
  if(ended.error||!ended.data)throw Error("QA End compare-and-set failed");
  const retired=await afterTick(endAt.getTime());
  const removed=await room();expect(removed.status).toBe("retired");expect(await new DailyApi().get(removed)).toBeNull();
  evidence.endedRoomRetiredByTimer={requestId:retired.requestId,counts:retired.counts,providerGet:404};
  expect(retired.requestId).not.toBe(preserved.requestId);evidence.passed=true;
},210_000);
