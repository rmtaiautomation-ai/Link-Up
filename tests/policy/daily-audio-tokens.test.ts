import { randomUUID,createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll,afterEach,beforeAll,beforeEach,expect,test,vi } from "vitest";
import { createDailyTestDb } from "./daily-shared-fixture";
import { calcomSqlTransport } from "./calcom-sql-fixture";
import { dailyProviderFixture,fixtureDailyToken } from "./daily-token-fixture";
import { ensureDailyRoom,retireDailyRoom } from "@/lib/daily/rooms";
import { dailyParticipantId,issueDailyJoin,type DailyActor } from "@/lib/daily/tokens";

const org="a0000000-0000-4000-8000-000000000001", foreign="a0000000-0000-4000-8000-000000000002";
const host="b0000000-0000-4000-8000-000000000001", domain="qa-audio.daily.co";
let db:PGlite, id:string;
let provider:ReturnType<typeof dailyProviderFixture>;
const fetchMock=vi.fn<typeof fetch>();
const actor:DailyActor={ kind:"member",identity:host,displayName:"QA host" };
const authorize=vi.fn(async()=>{});
const transport=()=>calcomSqlTransport(db);
const join=(who=actor,check=authorize)=>issueDailyJoin(transport(),org,id,who,check);
beforeAll(async()=>{ db=await createDailyTestDb(true); });
afterAll(async()=>{ await db?.close(); });
afterEach(()=>{ vi.unstubAllGlobals();vi.unstubAllEnvs(); });
beforeEach(async()=>{
  await db.exec("truncate organizations,clients,meetings,org_members,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)",[org,foreign]);
  id=randomUUID();
  await db.query("insert into meetings(id,org_id,host_id,meeting_type,status,room_id,starts_at,ends_at) values($1,$2,$3,'instant','active','unchanged-jitsi',now(),now()+interval '1 hour')",[id,org,host]);
  vi.stubEnv("DAILY_API_KEY","fixture-secret-not-to-log");vi.stubEnv("DAILY_DOMAIN",domain);
  provider=dailyProviderFixture(domain);fetchMock.mockReset().mockImplementation(provider.fetcher);vi.stubGlobal("fetch",fetchMock);
  authorize.mockReset().mockResolvedValue(undefined);
});

test.each(["member","guest"] as const)("%s gets scoped audio/screen-video non-owner access without storing JWTs",async kind=>{
  const who={ ...actor,kind,identity:kind==="guest"?"booking-capability-never-store":host };
  const credential=await join(who);expect(credential.joinReady).toBe(true);
  const p=provider.tokens[0]!;
  expect(p).toMatchObject({room_name:expect.stringContaining(id.replaceAll("-","")),is_owner:false,
    eject_at_token_exp:false,enable_screenshare:true,start_video_off:true,enable_recording:false,
    start_cloud_recording:false,auto_start_transcription:false,permissions:{canSend:["audio","screenVideo"],canAdmin:false}});
  expect(p.exp-p.nbf).toBe(125);expect(p.user_id).toBe(dailyParticipantId(id,who));expect(p.user_id).not.toContain(who.identity);
  const saved=JSON.stringify((await db.query("select * from daily_conference_token_requests")).rows);
  expect(saved).not.toContain(credential.token);expect(saved).not.toContain(who.identity);
  expect(authorize).toHaveBeenCalledTimes(2);
});

test("repeat token requests are rate limited before extra provider work",async()=>{
  await join();const calls=fetchMock.mock.calls.length;
  await expect(join()).rejects.toHaveProperty("code","backoff");expect(fetchMock).toHaveBeenCalledTimes(calls);
});

test("a prewarmed room is verified and minted concurrently without a room update",async()=>{
  await ensureDailyRoom(transport(),org,id);fetchMock.mockClear();
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  let verificationStarted=false,tokenStarted=false;
  fetchMock.mockImplementation(async(input,init)=>{
    if(String(input).endsWith("meeting-tokens"))tokenStarted=true;
    else if(!init?.method){verificationStarted=true;await held;}
    return provider.fetcher(input,init);
  });
  const waiting=join();
  await vi.waitFor(()=>{expect(tokenStarted).toBe(true);expect(verificationStarted).toBe(true);});
  expect((await db.query("select issued_at from daily_conference_token_requests")).rows[0]).toHaveProperty("issued_at",null);
  release();await waiting;
  expect(fetchMock.mock.calls.filter(([url,init])=>String(url).includes("/rooms")&&init?.method==="POST")).toHaveLength(0);
  expect(fetchMock.mock.calls).toHaveLength(2);
});

test("different participants can join a ready room simultaneously without exclusive room updates",async()=>{
  await ensureDailyRoom(transport(),org,id);fetchMock.mockClear();
  const credentials=await Promise.all([join(),join({...actor,identity:randomUUID()}),join({...actor,identity:randomUUID()})]);
  expect(credentials).toHaveLength(3);expect(provider.tokens).toHaveLength(3);expect(provider.rooms.size).toBe(1);
  expect(fetchMock.mock.calls.some(([url,init])=>String(url).includes("/rooms")&&init?.method==="POST")).toBe(false);
});

test("joining during prewarm waits for the same durable room rather than creating a duplicate",async()=>{
  let release!:()=>void,creating=false,readCount=0;
  const held=new Promise<void>(resolve=>{release=resolve;});
  fetchMock.mockImplementation(async(input,init)=>{
    if(String(input).endsWith("/rooms")&&init?.method==="POST"){creating=true;await held;}
    return provider.fetcher(input,init);
  });
  const warming=ensureDailyRoom(transport(),org,id);
  await vi.waitFor(()=>expect(creating).toBe(true));
  const waiting=issueDailyJoin(calcomSqlTransport(db,name=>{if(name==="read_daily_conference_room")readCount++;return null;}),org,id,actor,authorize);
  await vi.waitFor(()=>expect(readCount).toBeGreaterThan(0));
  expect(provider.tokens).toHaveLength(0);
  release();const [room,credential]=await Promise.all([warming,waiting]);
  expect(credential.roomUrl).toBe(room.room_url);expect(provider.rooms.size).toBe(1);
  expect(fetchMock.mock.calls.filter(([url,init])=>String(url).endsWith("/rooms")&&init?.method==="POST")).toHaveLength(1);
});

test("room policy drift fails closed even when token creation succeeds",async()=>{
  const room=await ensureDailyRoom(transport(),org,id);
  provider.rooms.get(room.room_name)!.config.permissions.canSend=["audio","video"];
  await expect(join()).rejects.toHaveProperty("code","provider_invalid_response");
  expect((await db.query("select issued_at from daily_conference_token_requests")).rows[0]).toHaveProperty("issued_at",null);
});

test("an exact legacy audio-only room upgrades in place before join access is returned",async()=>{
  const room=await ensureDailyRoom(transport(),org,id),actual=provider.rooms.get(room.room_name)!;
  actual.config.enable_screenshare=false;actual.config.permissions.canSend=["audio"];
  const credential=await join();
  expect(credential.roomUrl).toBe(room.room_url);expect(provider.rooms.size).toBe(1);
  const updated=provider.rooms.get(room.room_name)!;
  expect(updated.id).toBe(room.provider_room_id);
  expect(updated.config).toMatchObject({enable_screenshare:true,permissions:{canSend:["audio","screenVideo"],canAdmin:false}});
  expect((await db.query("select status,generation from daily_meeting_rooms")).rows).toEqual([{status:"ready",generation:1}]);
});

test("legacy policy update failure withholds the minted credential and is retryable",async()=>{
  const room=await ensureDailyRoom(transport(),org,id),actual=provider.rooms.get(room.room_name)!;
  actual.config.enable_screenshare=false;actual.config.permissions.canSend=["audio"];
  fetchMock.mockImplementation((url,init)=>String(url).endsWith(room.room_name)&&init?.method==="POST"
    ?Promise.resolve(Response.json({},{status:500})):provider.fetcher(url,init));
  await expect(join()).rejects.toHaveProperty("code","provider_unavailable");
  expect((await db.query("select issued_at from daily_conference_token_requests")).rows[0]).toHaveProperty("issued_at",null);
  await db.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second';update daily_conference_token_requests set next_request_at=now()-interval '1 second'");
  fetchMock.mockImplementation(provider.fetcher);expect((await join()).roomUrl).toBe(room.room_url);
});

test("screen-audio permission drift is rejected without silently rewriting the room",async()=>{
  const room=await ensureDailyRoom(transport(),org,id);provider.rooms.get(room.room_name)!.config.permissions.canSend.push("screenAudio");
  fetchMock.mockClear();await expect(join()).rejects.toHaveProperty("code","provider_invalid_response");
  expect(fetchMock.mock.calls.some(([,init])=>init?.method==="POST"&&String(init.body).includes('"privacy"'))).toBe(false);
});

test("concurrent participants upgrading a legacy room retain one provider identity",async()=>{
  const room=await ensureDailyRoom(transport(),org,id),actual=provider.rooms.get(room.room_name)!;
  actual.config.enable_screenshare=false;actual.config.permissions.canSend=["audio"];
  const credentials=await Promise.all([join(),join({...actor,identity:randomUUID()}),join({...actor,identity:randomUUID()})]);
  expect(credentials.every(c=>c.roomUrl===room.room_url)).toBe(true);expect(provider.rooms.size).toBe(1);
  expect(provider.rooms.get(room.room_name)!.id).toBe(room.provider_room_id);
});

test("ending during a legacy policy upgrade cannot release new meeting credentials",async()=>{
  const room=await ensureDailyRoom(transport(),org,id),actual=provider.rooms.get(room.room_name)!;
  actual.config.enable_screenshare=false;actual.config.permissions.canSend=["audio"];
  fetchMock.mockImplementation(async(url,init)=>{
    const response=await provider.fetcher(url,init);
    if(String(url).endsWith(room.room_name)&&init?.method==="POST")await db.exec("update meetings set status='ended'");
    return response;
  });
  await expect(join()).rejects.toHaveProperty("code","conflict");
  expect((await db.query("select issued_at from daily_conference_token_requests")).rows[0]).toHaveProperty("issued_at",null);
});
test("simultaneous requests cannot mint multiple tokens for one actor",async()=>{
  await ensureDailyRoom(transport(),org,id);
  const results=await Promise.allSettled([join(),join(),join()]);
  expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);expect(provider.tokens).toHaveLength(1);
});
test("a reconnect after the cooldown obtains fresh credentials for the same room",async()=>{
  const first=await join();await db.exec("update daily_conference_token_requests set next_request_at=now()-interval '1 second'");
  const second=await join();expect(second.roomUrl).toBe(first.roomUrl);expect(provider.rooms.size).toBe(1);expect(provider.tokens).toHaveLength(2);
});
test("room-level budget limits rotating actor identities to 30 requests per minute",async()=>{
  const room=await ensureDailyRoom(transport(),org,id);
  for(let n=0;n<31;n++){
    const claim=await transport().rpc("claim_daily_conference_token",{p_org_id:org,p_meeting_id:id,p_generation:room.generation,p_subject_hash:createHash("sha256").update(String(n)).digest("hex")});
    expect(claim.error).toBeNull();expect(claim.data).toHaveProperty("outcome",n===30?"backoff":"claimed");
  }
});
test("access revoked during minting withholds the already generated credential",async()=>{
  let permitted=true;
  const check=vi.fn(async()=>{if(!permitted)throw new Error("Access denied");});
  fetchMock.mockImplementation(async(input,init)=>{const r=await provider.fetcher(input,init);if(String(input).endsWith("meeting-tokens"))permitted=false;return r;});
  await expect(join(actor,check)).rejects.toThrow("Access denied");
  expect((await db.query("select issued_at from daily_conference_token_requests")).rows[0]).toHaveProperty("issued_at",null);
});
test.each(["cancelled","ended"])("a %s transition during minting cannot finalize credentials",async status=>{
  fetchMock.mockImplementation(async(input,init)=>{const r=await provider.fetcher(input,init);if(String(input).endsWith("meeting-tokens"))await db.query("update meetings set status=$1",[status]);return r;});
  await expect(join()).rejects.toHaveProperty("code","conflict");
});
test("retirement while minting cannot finalize the old room generation",async()=>{
  fetchMock.mockImplementation(async(input,init)=>{const r=await provider.fetcher(input,init);if(String(input).endsWith("meeting-tokens"))await retireDailyRoom(transport(),org,id);return r;});
  await expect(join()).rejects.toHaveProperty("code","conflict");
});
test.each(["room","owner","permissions","screenAudio","screenDisabled","expiry","recording","admin","malformed"])("provider %s mismatch fails closed without storing a credential",async field=>{
  fetchMock.mockImplementation(async(input,init)=>{
    if(!String(input).endsWith("meeting-tokens"))return provider.fetcher(input,init);
    const {properties:p}=JSON.parse(String(init?.body));
    if(field==="room")p.room_name="other-room";if(field==="owner")p.is_owner=true;
    if(field==="permissions")p.permissions.canSend=["audio","video"];if(field==="expiry")p.exp+=3600;
    if(field==="screenAudio")p.permissions.canSend.push("screenAudio");if(field==="screenDisabled")p.enable_screenshare=false;
    if(field==="recording")p.enable_recording="cloud";if(field==="admin")p.permissions.canAdmin=true;
    return Response.json({token:field==="malformed"?"not-a-jwt":fixtureDailyToken(p)});
  });
  await expect(join()).rejects.toHaveProperty("code","provider_invalid_response");
  expect((await db.query("select issued_at from daily_conference_token_requests")).rows[0]).toHaveProperty("issued_at",null);
});
test.each([401,403,429,500])("token HTTP %s is sanitized and remains rate limited",async status=>{
  fetchMock.mockImplementation((input,init)=>String(input).endsWith("meeting-tokens")?Promise.resolve(Response.json({error:"secret provider detail"},{status})):provider.fetcher(input,init));
  await expect(join()).rejects.toMatchObject({message:expect.not.stringContaining("secret provider detail")});
  await expect(join()).rejects.toHaveProperty("code","backoff");
});
test("legitimate overrun renews an expired provider join window using the same room",async()=>{
  const room=await ensureDailyRoom(transport(),org,id);
  await db.exec("update meetings set ends_at=now()-interval '3 hours',last_activity_at=now()");
  // Same source hash established before issuance, representing an already-running overrun.
  await db.exec("update daily_meeting_rooms r set expires_at=now()-interval '1 minute',source_hash=public.daily_meeting_source_hash(m) from meetings m where m.id=r.meeting_id");
  const result=await join();expect(result.roomUrl).toBe(room.room_url);expect(provider.rooms.size).toBe(1);
  expect(Date.parse(result.expiresAt)).toBeGreaterThan(Date.now());
});
test("an abandoned overrun cannot renew provider access",async()=>{
  await ensureDailyRoom(transport(),org,id);fetchMock.mockClear();
  await db.exec("update meetings set ends_at=now()-interval '3 hours',last_activity_at=now()-interval '121 seconds'");
  await expect(join()).rejects.toHaveProperty("code","unavailable");expect(fetchMock).not.toHaveBeenCalled();
});
test("published room disappearance is never repaired by creating an old room name",async()=>{
  await ensureDailyRoom(transport(),org,id);provider.rooms.clear();fetchMock.mockClear();
  await expect(join()).rejects.toHaveProperty("code","provider_unavailable");expect(provider.rooms.size).toBe(0);
  expect(fetchMock.mock.calls.some(([url,init])=>String(url).endsWith("/rooms")&&init?.method==="POST")).toBe(false);
});
test("failed fixed-policy update can recover without replacing a published identity",async()=>{
  const room=await ensureDailyRoom(transport(),org,id);
  // A normal ready room no longer needs an update; force the renewal path.
  await db.exec("update daily_meeting_rooms set expires_at=now()+interval '1 minute'");
  fetchMock.mockImplementation((input,init)=>String(input).endsWith(room.room_name)&&init?.method==="POST"?Promise.resolve(Response.json({},{status:500})):provider.fetcher(input,init));
  await expect(join()).rejects.toHaveProperty("code","provider_unavailable");
  await db.exec("update daily_meeting_rooms set retry_at=now()-interval '1 second';update daily_conference_token_requests set next_request_at=now()-interval '1 second'");
  fetchMock.mockImplementation(provider.fetcher);
  expect((await join()).roomUrl).toBe(room.room_url);expect(provider.rooms.size).toBe(1);
});
test("foreign organizations cannot mint for another meeting",async()=>{
  await expect(issueDailyJoin(transport(),foreign,id,actor,authorize)).rejects.toHaveProperty("code","unavailable");
  expect(fetchMock).not.toHaveBeenCalled();
});
test.each(["anon","authenticated"])("%s cannot read token metadata or call token RPCs",async role=>{
  await ensureDailyRoom(transport(),org,id);await db.exec(`set role ${role}`);
  try{
    await expect(db.query("select * from daily_conference_token_requests")).rejects.toHaveProperty("code","42501");
    await expect(db.query("select * from daily_conference_rate_windows")).rejects.toHaveProperty("code","42501");
    const calls:[string,unknown[]][]=[
      ["read_daily_conference_room($1,$2)",[org,id]], ["claim_daily_audio_room($1,$2,$3)",[org,id,domain]],
      ["claim_daily_conference_token($1,$2,$3,$4)",[org,id,1,"a".repeat(64)]],
      ["finish_daily_conference_token($1,$2,$3,$4,$5,$6)",[org,id,1,"a".repeat(64),randomUUID(),new Date().toISOString()]],
      ["release_daily_conference_token($1,$2,$3,$4,$5)",[org,id,1,"a".repeat(64),randomUUID()]],
    ];
    for(const [call,args]of calls)await expect(db.query(`select ${call}`,args)).rejects.toHaveProperty("code","42501");
  }finally{await db.exec("reset role");}
});
test("reapplying the migration preserves issuance history and room identity",async()=>{
  await join();const before=(await db.query("select * from daily_conference_token_requests")).rows;
  await db.exec(readFileSync("supabase/migrations/20261022000300_daily_audio_tokens.sql","utf8"));
  expect((await db.query("select * from daily_conference_token_requests")).rows).toEqual(before);
});
