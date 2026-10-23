import { randomUUID,createHash } from "node:crypto";
import { mkdirSync,writeFileSync } from "node:fs";
import { createClient,type SupabaseClient } from "@supabase/supabase-js";
import { afterAll,beforeAll,beforeEach,onTestFailed,expect,test } from "vitest";
import { admin,anon } from "../policy/fixtures";
import { ensureDailyRoom,retireDailyRoom } from "@/lib/daily/rooms";
import { issueDailyJoin } from "@/lib/daily/tokens";

// Real hosted PostgreSQL, real authenticated sessions, one real Daily QA room.
// No conference joins, Cal.com, mail, deployments, billing or business records.
const runId=randomUUID().slice(0,8),orgs=[randomUUID(),randomUUID()],teamId=randomUUID();
const meetingIds=[randomUUID(),randomUUID()];
const users:{id:string;client:SupabaseClient}[]=[];
const evidence:Record<string,unknown>={scope:"hosted_supabase_authenticated_rls_concurrency_real_daily_api_no_joins",checksPassed:false};
let resourceCreated=false,fixturesReady=false,failedTests=0;
beforeEach(()=>{onTestFailed(()=>{failedTests++;});});
function requireSuccess(error:{code?:string;message?:string}|null,label:string){if(error)throw new Error(`QA ${label} failed (${error.code??"unknown"}).`);}
function manifest(){mkdirSync("test-results",{recursive:true});writeFileSync("test-results/daily-hosted-private.json",JSON.stringify({runId,orgs,teamId,meetingIds,userIds:users.map(u=>u.id),resourceCreated}));}
async function room(){const r=await admin.from("daily_meeting_rooms").select("*").eq("meeting_id",meetingIds[0]!).single();requireSuccess(r.error,"resource read");return r.data!;}
async function authorize(userIndex:number){
  const user=users[userIndex]!;
  const m=await user.client.from("org_members").select("user_id").eq("org_id",orgs[0]!).eq("user_id",user.id).eq("status","active").is("removed_at",null).maybeSingle();
  if(m.error||!m.data)throw new Error("QA access denied.");
  const access=await user.client.from("meetings").select("id").eq("id",meetingIds[0]!).maybeSingle();
  if(access.error||!access.data)throw new Error("QA access denied.");
}
beforeAll(async()=>{
  if(process.env.DAILY_HOSTED_ACCEPTANCE!=="1")throw new Error("Set DAILY_HOSTED_ACCEPTANCE=1 for bounded hosted verification.");
  manifest();
  const org=await admin.from("organizations").insert(orgs.map((id,i)=>({id,name:`RH_TEST_DAILY_${runId}_${i}`,slug:`rh-test-daily-${runId}-${i}`})));
  requireSuccess(org.error,"organizations");
  const team=await admin.from("teams").insert({id:teamId,org_id:orgs[0],name:`Daily QA ${runId}`,slug:`daily-qa-${runId}`});requireSuccess(team.error,"team");
  const password=`Aa9!${randomUUID()}`;
  for(let i=0;i<4;i++){
    const email=`rh-test-daily-${runId}-${i}@example.com`;
    const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
    requireSuccess(created.error,"auth user");if(!created.data.user)throw new Error("QA user missing.");
    // Persist exact cleanup identity before any later operation can fail.
    const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
    users.push({id:created.data.user.id,client});manifest();
    const signed=await client.auth.signInWithPassword({email,password});requireSuccess(signed.error,"sign-in");
    const member=await admin.from("org_members").insert({org_id:orgs[i===3?1:0],user_id:created.data.user.id,role:"team_member",status:"active"});requireSuccess(member.error,"membership");
  }
  requireSuccess((await admin.from("team_members").insert([0,1].map(i=>({team_id:teamId,user_id:users[i]!.id,team_role:"member"})))).error,"team membership");
  const now=Date.now();
  requireSuccess((await admin.from("meetings").insert(meetingIds.map((id,i)=>({id,org_id:orgs[0],host_id:users[0]!.id,
    team_id:i===0?teamId:null,meeting_type:i===0?"team_meeting":"instant",status:"active",title:`Disposable Daily QA ${runId}`,
    room_id:`rh-test-daily-unchanged-${id}`,starts_at:new Date(now).toISOString(),ends_at:new Date(now+3600000).toISOString()})))).error,"meetings");
  // A durable deterministic reservation exists even if provider creation/save fails.
  resourceCreated=true;manifest();
  await ensureDailyRoom(admin,orgs[0]!,meetingIds[0]!);
  fixturesReady=true;
});
afterAll(async()=>{
  try{
    if(resourceCreated){await retireDailyRoom(admin,orgs[0]!,meetingIds[0]!);evidence.realProviderResourceRetired=true;}
    // Only this manifest's exact IDs; no global rh-test purge helper.
    requireSuccess((await admin.from("daily_meeting_rooms").delete().eq("org_id",orgs[0]!).in("meeting_id",meetingIds)).error,"resource cleanup");
    requireSuccess((await admin.from("meetings").delete().eq("org_id",orgs[0]!).in("id",meetingIds)).error,"meeting cleanup");
    requireSuccess((await admin.from("team_members").delete().eq("team_id",teamId)).error,"team membership cleanup");
    requireSuccess((await admin.from("teams").delete().eq("id",teamId).eq("org_id",orgs[0]!)).error,"team cleanup");
    for(const user of users){requireSuccess((await admin.from("org_members").delete().eq("user_id",user.id).in("org_id",orgs)).error,"membership cleanup");}
    requireSuccess((await admin.from("notifications").delete().in("org_id",orgs)).error,"QA notification cleanup");
    requireSuccess((await admin.from("audit_log").delete().in("org_id",orgs)).error,"QA audit cleanup");
    requireSuccess((await admin.from("organizations").delete().in("id",orgs).like("slug",`rh-test-daily-${runId}-%`)).error,"organization cleanup");
    for(const user of users)requireSuccess((await admin.auth.admin.deleteUser(user.id)).error,"auth cleanup");
    const remaining=await admin.from("organizations").select("id").in("id",orgs);requireSuccess(remaining.error,"cleanup verification");expect(remaining.data).toHaveLength(0);
    const remainingRooms=await admin.from("daily_meeting_rooms").select("meeting_id").in("meeting_id",meetingIds);requireSuccess(remainingRooms.error,"resource cleanup verification");expect(remainingRooms.data).toHaveLength(0);
    for(const table of ["daily_conference_token_requests","daily_conference_rate_windows"]){
      const remainingTokenRows=await admin.from(table).select("meeting_id").in("meeting_id",meetingIds);requireSuccess(remainingTokenRows.error,"token cleanup verification");expect(remainingTokenRows.data).toHaveLength(0);
    }
    const remainingProfiles=await admin.from("profiles").select("id").in("id",users.map(u=>u.id));requireSuccess(remainingProfiles.error,"profile cleanup verification");expect(remainingProfiles.data).toHaveLength(0);
    evidence.cleanupConfirmed=true;evidence.remainingQaOrganizations=0;evidence.remainingQaResources=0;
    evidence.remainingQaProfiles=0;evidence.remainingTokenMetadata=0;
    evidence.checksPassed=fixturesReady&&failedTests===0;
  }finally{
    evidence.fixturesReady=fixturesReady;evidence.finishedAt=new Date().toISOString();
    mkdirSync("output/daily-migration/phase3",{recursive:true});
    writeFileSync("output/daily-migration/phase3/hosted-results.json",JSON.stringify(evidence,null,2)+"\n");
  }
});

test("authorized host and team member read the actual persisted room through authenticated RLS",async()=>{
  for(const index of [0,1]){
    const r=await users[index]!.client.from("daily_meeting_rooms").select("meeting_id,room_url,status").eq("meeting_id",meetingIds[0]!);
    expect(r.error?.code).toBeUndefined();expect(r.data?.length).toBe(1);expect(r.data?.[0]?.status).toBe("ready");
  }
});
test("same-org outsider and foreign-org member receive zero private room rows",async()=>{
  expect((await room()).status).toBe("ready");
  for(const index of [2,3]){
    const r=await users[index]!.client.from("daily_meeting_rooms").select("meeting_id,room_url").eq("meeting_id",meetingIds[0]!);
    expect(r.error?.code).toBeUndefined();expect(r.data?.length).toBe(0);
  }
});
test("anonymous and authenticated sessions cannot read internal token or worker metadata",async()=>{
  for(const client of [anon,users[0]!.client]){
    for(const table of ["daily_conference_token_requests","daily_conference_rate_windows"]){
      expect((await client.from(table).select("meeting_id").limit(1)).error?.code).toBe("42501");
    }
    expect((await client.from("daily_meeting_rooms").select("lease_id").eq("meeting_id",meetingIds[0]!)).error?.code).toBe("42501");
  }
});
test("ordinary authenticated and anonymous sessions cannot mutate resources or invoke service-only RPCs",async()=>{
  const base={p_org_id:orgs[0],p_meeting_id:meetingIds[0]},lease={...base,p_generation:1,p_lease_id:randomUUID()};
  const token={...lease,p_subject_hash:"a".repeat(64)};
  const calls:[string,Record<string,unknown>][]=[
    ["claim_daily_meeting_room",{...base,p_domain:process.env.DAILY_DOMAIN}],
    ["daily_meeting_room_lease_valid",lease],
    ["finish_daily_meeting_room",{...lease,p_provider_room_id:randomUUID(),p_room_url:"https://qa.daily.co/unused"}],
    ["fail_daily_meeting_room",{...lease,p_error_code:"database"}],
    ["begin_daily_meeting_room_retirement",base],
    ["finish_daily_meeting_room_retirement",{...lease,p_deleted:true}],
    ["read_daily_conference_room",base], ["claim_daily_audio_room",{...base,p_domain:process.env.DAILY_DOMAIN}],
    ["claim_daily_conference_token",{...base,p_generation:1,p_subject_hash:"a".repeat(64)}],
    ["finish_daily_conference_token",{...token,p_expires_at:new Date(Date.now()+120000).toISOString()}],
    ["release_daily_conference_token",token],
  ];
  for(const client of [anon,users[0]!.client]){
    expect((await client.from("daily_meeting_rooms").update({status:"retired"}).eq("meeting_id",meetingIds[0]!)).error?.code).toBe("42501");
    for(const [name,args]of calls)expect((await client.rpc(name,args)).error?.code,`${name} must deny at privileges`).toBe("42501");
  }
});
test("independent hosted concurrent room claims obtain one worker lease and one reservation",async()=>{
  const args={p_org_id:orgs[0],p_meeting_id:meetingIds[1],p_domain:process.env.DAILY_DOMAIN};
  const results=await Promise.all(Array.from({length:5},()=>admin.rpc("claim_daily_meeting_room",args)));
  for(const r of results)expect(r.error?.code).toBeUndefined();
  expect(results.filter(r=>r.data?.outcome==="claimed")).toHaveLength(1);
  expect(results.filter(r=>r.data?.outcome==="busy")).toHaveLength(4);
  const current=results.find(r=>r.data?.outcome==="claimed")!.data;
  const lease={p_org_id:orgs[0],p_meeting_id:meetingIds[1],p_generation:1};
  const stale=await admin.rpc("finish_daily_meeting_room",{...lease,p_lease_id:randomUUID(),p_provider_room_id:randomUUID(),p_room_url:`https://${process.env.DAILY_DOMAIN}/${current.room_name}`});
  expect(stale.error?.code).toBeUndefined();expect(stale.data).toBe(false);
  // SQL-only identity: no provider create/token request is made for this fixture.
  const completed=await admin.rpc("finish_daily_meeting_room",{...lease,p_lease_id:current.lease_id,p_provider_room_id:randomUUID(),p_room_url:`https://${process.env.DAILY_DOMAIN}/${current.room_name}`});
  expect(completed.error?.code).toBeUndefined();expect(completed.data).toBe(true);
  const rows=await admin.from("daily_meeting_rooms").select("meeting_id").eq("meeting_id",meetingIds[1]!);expect(rows.data?.length).toBe(1);
});
test("foreign org service requests cannot claim another organization's room",async()=>{
  const r=await admin.rpc("claim_daily_meeting_room",{p_org_id:orgs[1],p_meeting_id:meetingIds[0],p_domain:process.env.DAILY_DOMAIN});
  expect(r.error?.code).toBe("P0002");
});
test("concurrent hosted token requests allow one lease for a subject and back off duplicates",async()=>{
  const args={p_org_id:orgs[0],p_meeting_id:meetingIds[0],p_generation:1,p_subject_hash:createHash("sha256").update("concurrency-qa").digest("hex")};
  const results=await Promise.all(Array.from({length:5},()=>admin.rpc("claim_daily_conference_token",args)));
  for(const r of results)expect(r.error?.code).toBeUndefined();
  expect(results.filter(r=>r.data?.outcome==="claimed")).toHaveLength(1);expect(results.filter(r=>r.data?.outcome==="backoff")).toHaveLength(4);
  const claimed=results.find(r=>r.data?.outcome==="claimed")!.data;
  const wrongLease=await admin.rpc("finish_daily_conference_token",{...args,p_lease_id:randomUUID(),p_expires_at:new Date(Date.now()+120000).toISOString()});
  expect(wrongLease.error?.code).toBeUndefined();expect(wrongLease.data).toBe(false);
  const excessiveExpiry=await admin.rpc("finish_daily_conference_token",{...args,p_lease_id:claimed.lease_id,p_expires_at:new Date(Date.now()+3600000).toISOString()});
  expect(excessiveExpiry.error?.code).toBeUndefined();expect(excessiveExpiry.data).toBe(false);
  const released=await admin.rpc("release_daily_conference_token",{...args,p_lease_id:claimed.lease_id});expect(released.error?.code).toBeUndefined();expect(released.data).toBe(true);
});
test("a changed schedule prevents the old reservation from issuing new credentials",async()=>{
  requireSuccess((await admin.from("meetings").update({ends_at:new Date(Date.now()+7200000).toISOString()}).eq("id",meetingIds[1]!).eq("org_id",orgs[0]!)).error,"QA schedule change");
  const base={p_org_id:orgs[0],p_meeting_id:meetingIds[1]};
  for(const [name,args]of [
    ["read_daily_conference_room",base],
    ["claim_daily_audio_room",{...base,p_domain:process.env.DAILY_DOMAIN}],
    ["claim_daily_conference_token",{...base,p_generation:1,p_subject_hash:"b".repeat(64)}],
  ] as [string,Record<string,unknown>][]){
    const result=await admin.rpc(name,args);expect(result.error?.code).toBeUndefined();expect(result.data?.outcome).toBe("unavailable");
  }
});
test("the real shared issuer saves scoped issuance metadata through hosted SQL and preserves the app meeting ID",async()=>{
  const before=await room();
  const credential=await issueDailyJoin(admin,orgs[0]!,meetingIds[0]!,{kind:"member",identity:users[0]!.id,displayName:"Disposable hosted Daily QA"},()=>authorize(0));
  expect(credential.joinReady).toBe(true);expect(typeof credential.token).toBe("string");
  expect(Date.parse(credential.expiresAt)-Date.now()).toBeLessThanOrEqual(120000);
  const after=await room();expect(after.provider_room_id).toBe(before.provider_room_id);
  const stored=await admin.from("daily_conference_token_requests").select("issued_at,expires_at").eq("meeting_id",meetingIds[0]!).not("issued_at","is",null);
  expect(stored.error?.code).toBeUndefined();expect(stored.data?.length).toBe(1);
  const meeting=await admin.from("meetings").select("room_id").eq("id",meetingIds[0]!).single();expect(meeting.data?.room_id).toBe(`rh-test-daily-unchanged-${meetingIds[0]}`);
});
test("membership removal during actual token issuance withholds the token and removes RLS visibility",async()=>{
  let checks=0;
  const check=async()=>{
    checks++;
    if(checks===3)requireSuccess((await admin.from("org_members").update({removed_at:new Date().toISOString()}).eq("org_id",orgs[0]!).eq("user_id",users[1]!.id)).error,"QA membership removal");
    await authorize(1);
  };
  await expect(issueDailyJoin(admin,orgs[0]!,meetingIds[0]!,{kind:"member",identity:users[1]!.id,displayName:"Disposable revoked QA"},check)).rejects.toThrow("QA access denied.");
  const visible=await users[1]!.client.from("daily_meeting_rooms").select("meeting_id").eq("meeting_id",meetingIds[0]!);
  expect(visible.error?.code).toBeUndefined();expect(visible.data?.length).toBe(0);
});
test("an actual cancellation fences pending finalization and all subsequent resource access",async()=>{
  const args={p_org_id:orgs[0],p_meeting_id:meetingIds[0],p_generation:1,p_subject_hash:createHash("sha256").update("cancel-qa").digest("hex")};
  const claimed=await admin.rpc("claim_daily_conference_token",args);expect(claimed.error?.code).toBeUndefined();expect(claimed.data?.outcome).toBe("claimed");
  requireSuccess((await admin.from("meetings").update({status:"cancelled",cancelled_at:new Date().toISOString()}).eq("id",meetingIds[0]!).eq("org_id",orgs[0]!)).error,"QA cancellation");
  const finished=await admin.rpc("finish_daily_conference_token",{...args,p_lease_id:claimed.data.lease_id,p_expires_at:new Date(Date.now()+120000).toISOString()});
  expect(finished.error?.code).toBeUndefined();expect(finished.data).toBe(false);
  const later=await admin.rpc("read_daily_conference_room",{p_org_id:orgs[0],p_meeting_id:meetingIds[0]});expect(later.error?.code).toBeUndefined();expect(later.data?.outcome).toBe("unavailable");
});
