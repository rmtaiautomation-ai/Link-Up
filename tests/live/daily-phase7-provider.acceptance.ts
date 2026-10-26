import {createHmac,randomUUID} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import type {PGlite} from "@electric-sql/pglite";
import type {SupabaseClient} from "@supabase/supabase-js";
import {afterAll,beforeAll,expect,test,vi} from "vitest";
import {createDailyTestDb} from "../policy/daily-shared-fixture";
import {calcomSqlTransport} from "../policy/calcom-sql-fixture";
import {dailyClientMeetingSelected,dailyMemberMeetingSelected} from "@/lib/daily/selection";
import {runDailyLifecycleWorker} from "@/lib/daily/lifecycle";
import {DailyApi,dailyRequest} from "@/lib/daily/api";
import {issueDailyJoin} from "@/lib/daily/tokens";
import type {DailyReservation} from "@/lib/daily/rooms";
const org=randomUUID(),uid=`phase7-qa-${randomUUID()}`,uid2=`phase7-qa-${randomUUID()}`,secret="local-only-phase7-signed-fixture";
let db:PGlite;
const evidence:Record<string,unknown>={scope:"Local signed webhook and real candidate SQL with actual Daily API; not vendor delivery, hosted SQL, email or human media",passed:false,mediaJoins:0};
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:secret,CALCOM_ORG_ID:org})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>calcomSqlTransport(db)}));
import {POST} from "@/app/api/webhooks/calcom/route";
beforeAll(async()=>{
  if(process.env.DAILY_PHASE7_PROVIDER_ACCEPTANCE!=="1")throw Error("Explicit DAILY_PHASE7_PROVIDER_ACCEPTANCE=1 required.");
  vi.stubEnv("DAILY_BACKEND_ORG_ID",org);vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID","");vi.stubEnv("DAILY_BOOKING_POC_UID","");
  db=await createDailyTestDb(true);
  for(const f of ["20261023000100_daily_lifecycle_worker.sql","20261023000200_daily_booking_lifecycle.sql","20261023000300_daily_internal_rollout.sql","20261026000100_daily_client_rollout.sql"])await db.exec(readFileSync(`supabase/migrations/${f}`,"utf8"));
  await db.query("insert into organizations(id) values($1)",[org]);
});
let tick=0;
async function deliver(triggerEvent:string,payload:Record<string,unknown>){
  const raw=JSON.stringify({triggerEvent,payload,createdAt:new Date(Date.now()-10000+(++tick)*1000).toISOString()});
  return POST(new Request("https://local.example/api/webhooks/calcom",{method:"POST",body:raw,headers:{"x-cal-signature-256":createHmac("sha256",secret).update(raw).digest("hex")}}));
}
afterAll(async()=>{
  try{
    if(db){const resources=(await db.query<{room_name:string}>("select room_name from daily_meeting_rooms where org_id=$1",[org])).rows;
      mkdirSync("test-results/daily-phase7-rollout",{recursive:true});writeFileSync("test-results/daily-phase7-rollout/provider-cleanup-manifest.json",JSON.stringify({org,roomNames:resources.map(r=>r.room_name)}));
      for(const r of resources){if(!/^rh-daily-[a-f0-9]{32}-[12]$/.test(r.room_name))throw Error("Unexpected cleanup scope");
        const removed=await dailyRequest(`/rooms/${r.room_name}`,{method:"DELETE"});if(!removed.ok&&removed.status!==404)throw Error("Exact provider cleanup failed");
        expect((await dailyRequest(`/rooms/${r.room_name}`)).status).toBe(404);}
      evidence.cleanupConfirmed=true;evidence.providerResources=resources.length;
    }
  }finally{await db?.close();vi.unstubAllEnvs();mkdirSync("output/daily-migration/phase7-rollout",{recursive:true});writeFileSync("output/daily-migration/phase7-rollout/provider-acceptance.json",JSON.stringify({...evidence,finishedAt:new Date().toISOString()},null,2));}
});
test("normal client create, assigned access, token, reschedule and cancellation converge with real Daily rooms",async()=>{
  const start=new Date(Date.now()+3600000).toISOString(),end=new Date(Date.now()+7200000).toISOString();
  const payload={uid,title:"Disposable local Phase 7 acceptance",startTime:start,endTime:end,attendees:[{name:"Disposable QA",email:"phase7-qa@example.com",timeZone:"Asia/Manila"}]};
  const created=await deliver("BOOKING_CREATED",payload);expect(created.status).toBe(200);const {meetingId}=await created.json();
  expect((await deliver("BOOKING_CREATED",payload)).status).toBe(200);
  const resources=async()=>(await db.query<DailyReservation>("select * from daily_meeting_rooms order by generation")).rows;
  const initial=(await resources())[0]!;expect((await resources()).length).toBe(1);
  expect(await dailyMemberMeetingSelected(calcomSqlTransport(db) as unknown as Pick<SupabaseClient,"from">,org,meetingId)).toBe(true);
  expect(await dailyClientMeetingSelected(calcomSqlTransport(db) as unknown as Pick<SupabaseClient,"from">,org,meetingId)).toBe(true);
  const actual=await new DailyApi().get(initial);expect(actual?.privacy).toBe("private");expect(actual?.config.permissions.canSend).toEqual(["audio"]);
  await db.query("update meetings set status='in_progress' where id=$1",[meetingId]);
  const credential=await issueDailyJoin(calcomSqlTransport(db),org,meetingId,{kind:"guest",identity:uid,displayName:"Disposable QA"},async()=>{
    const m=(await db.query<{status:string}>("select status from meetings where id=$1",[meetingId])).rows[0];if(m?.status!=="in_progress")throw Error("Not admitted");
  });expect(credential.joinReady).toBe(true);expect(credential.roomUrl).toBe(initial.room_url);
  evidence.privateRoomAndAudioToken=true;
  const moved=await deliver("BOOKING_RESCHEDULED",{...payload,uid:uid2,rescheduleUid:uid,startTime:new Date(Date.parse(start)+86400000).toISOString(),endTime:new Date(Date.parse(end)+86400000).toISOString()});
  expect(moved.status).toBe(503);expect(await new DailyApi().get(initial)).toBeNull();
  // Advance only the local SQL cooldown; never provider/global time.
  await db.exec("update daily_meeting_rooms set updated_at=now()-interval '2 minutes',retry_at=null,lease_until=null");
  expect(await runDailyLifecycleWorker(calcomSqlTransport(db))).toEqual({checked:1,retired:0,pending:0});
  const next=(await resources()).at(-1)!;expect(next.generation).toBe(2);expect(next.room_name).not.toBe(initial.room_name);expect((await new DailyApi().get(next))?.id).toBe(next.provider_room_id);
  const m=(await db.query<{id:string;booking_uid:string}>("select id,booking_uid from meetings")).rows;expect(m).toHaveLength(1);expect(m[0]).toEqual({id:meetingId,booking_uid:uid2});
  const canceled=await deliver("BOOKING_CANCELLED",{uid:uid2});expect(canceled.status).toBe(200);expect(await new DailyApi().get(next)).toBeNull();
  expect((await resources()).every(r=>r.status==="retired")).toBe(true);evidence.rescheduleAndCancelDeletedOldIdentities=true;evidence.passed=true;
},60_000);
