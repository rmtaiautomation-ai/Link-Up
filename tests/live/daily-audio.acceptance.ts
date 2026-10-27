import { randomUUID } from "node:crypto";
import { createServer,type Server } from "node:http";
import { readFileSync,mkdirSync,writeFileSync } from "node:fs";
import ts from "typescript";
import { chromium,type Browser,type BrowserContext,type Page } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll,beforeAll,expect,test,vi } from "vitest";
import { createDailyTestDb } from "../policy/daily-shared-fixture";
import { calcomSqlTransport } from "../policy/calcom-sql-fixture";
import { issueDailyJoin } from "@/lib/daily/tokens";
import { retireDailyRoom } from "@/lib/daily/rooms";
import { dailyRequest } from "@/lib/daily/api";

// Explicit, bounded real Daily check. No hosted schema, Cal.com, emails or JaaS.
// At most two successful QA participants, synthetic microphones, no cameras.
const evidence:Record<string,any>={scope:"local_candidate_sql_real_daily_sdk_synthetic_audio",checksPassed:false};
const org="d0000000-0000-4000-8000-000000000003", host="b0000000-0000-4000-8000-000000000003";
const ids=[randomUUID(),randomUUID()];
let db:PGlite|undefined,browser:Browser|undefined,server:Server|undefined,baseURL:string;
const contexts:BrowserContext[]=[];
beforeAll(async()=>{
  if(process.env.DAILY_AUDIO_LIVE_ACCEPTANCE!=="1")throw new Error("Set DAILY_AUDIO_LIVE_ACCEPTANCE=1 for this bounded provider check.");
  mkdirSync("test-results",{recursive:true});
  writeFileSync("test-results/daily-audio-private.json",JSON.stringify({org,ids,startedAt:new Date().toISOString()}));
  const realFetch=globalThis.fetch;
  vi.stubGlobal("fetch",async(...args:Parameters<typeof fetch>)=>{
    const r=await realFetch(...args);
    if(String(args[0]).includes("api.daily.co/v1/rooms")&&r.ok&&args[1]?.method!=="DELETE"){
      const body=await r.clone().json();if(body.config)evidence.observedRoomPolicy={privacy:body.privacy,recording:body.config.enable_recording,
        dialout:body.config.enable_dialout,permissions:body.config.permissions,camera:body.config.start_video_off,screen:body.config.enable_screenshare};
    }
    return r;
  });
  db=await createDailyTestDb(true);await db.query("insert into organizations(id) values($1)",[org]);
  for(const [index,id] of ids.entries())await db.query("insert into meetings(id,org_id,host_id,meeting_type,status,room_id,starts_at,ends_at) values($1,$2,$3,'instant','active','unchanged-jitsi',now(),now()+interval '1 hour')",[id,org,index===0?host:randomUUID()]);
  const client=ts.transpileModule(readFileSync("lib/daily/audio-client.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replaceAll('"@daily-co/daily-js"','"/daily.js"');
  const policy=ts.transpileModule(readFileSync("lib/daily/media-policy.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
  const sdk=readFileSync("node_modules/@daily-co/daily-js/dist/daily-esm.js");
  server=createServer((req,res)=>{
    res.setHeader("Cache-Control","no-store");res.setHeader("Referrer-Policy","no-referrer");
    if(req.url==="/daily.js"){res.setHeader("Content-Type","text/javascript");res.end(sdk);}
    else if(req.url==="/audio-client.js"){res.setHeader("Content-Type","text/javascript");res.end(client);}
    else if(req.url==="/media-policy"){res.setHeader("Content-Type","text/javascript");res.end(policy);}
    else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><title>Bounded Daily audio QA</title><script type="module">import Daily from "/daily.js";import{createDailyAudioCall}from"/audio-client.js";window.qa={Daily,createDailyAudioCall};</script>');}
  });
  await new Promise<void>(resolve=>server!.listen(0,"127.0.0.1",resolve));
  const address=server.address();if(!address||typeof address==="string")throw new Error("Local QA server unavailable");
  baseURL=`http://127.0.0.1:${address.port}`;
  browser=await chromium.launch({headless:true,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=no-user-gesture-required"]});
});
afterAll(async()=>{
  try{
    for(const context of contexts)await context.close();await browser?.close();
    if(db){
      const cleaned=[];
      for(const id of ids){
        if(!(await db.query("select id from meetings where id=$1",[id])).rows.length){cleaned.push("absent");continue;}
        const resources=(await db.query<{room_name:string}>("select room_name from daily_meeting_rooms where meeting_id=$1",[id])).rows;
        // Preserve exact cleanup identities privately even if a safety gate needs a later retry.
        if(resources.length)writeFileSync("test-results/daily-audio-private.json",JSON.stringify({org,ids,resources}));
        // Test teardown may fast-forward only its local SQL quiet-period gate;
        // all HTTP has settled before this hook, and no hosted state is touched.
        await db.query("update daily_meeting_rooms set retry_at=now()-interval '1 second',lease_until=null where meeting_id=$1",[id]);
        await retireDailyRoom(calcomSqlTransport(db),org,id).catch(async()=>{
          await db!.query("update daily_meeting_rooms set retry_at=now()-interval '1 second',lease_until=null where meeting_id=$1",[id]);
          await retireDailyRoom(calcomSqlTransport(db!),org,id);
        });
        const row=(await db.query<{status:string}>("select status from daily_meeting_rooms where meeting_id=$1",[id])).rows[0];
        cleaned.push(row?.status??"absent");
      }
      evidence.cleanupStates=cleaned;expect(cleaned.every(s=>s==="retired"||s==="absent")).toBe(true);
      evidence.cleanupConfirmed=true;
    }
  }finally{
    await db?.close();await new Promise<void>(resolve=>server?server.close(()=>resolve()):resolve());
    evidence.finishedAt=new Date().toISOString();mkdirSync("output/daily-migration/phase3",{recursive:true});
    writeFileSync("output/daily-migration/phase3/live-audio-results.json",JSON.stringify(evidence,null,2)+"\n");vi.unstubAllEnvs();vi.unstubAllGlobals();
  }
});
async function page():Promise<Page>{
  const context=await browser!.newContext({permissions:["microphone"]});contexts.push(context);
  await context.addInitScript(()=>{
    const w=window as any;w.capture={audio:0,video:0,screen:0,violations:0};w.pcs=[];
    const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async c=>{
      if(c?.video){w.capture.video++;throw new Error("Camera capture is forbidden in audio QA");}
      if(c?.audio)w.capture.audio++;return gum(c);
    };
    navigator.mediaDevices.getDisplayMedia=async()=>{w.capture.screen++;throw new Error("Screen capture forbidden in audio QA");};
    const PC=window.RTCPeerConnection;
    window.RTCPeerConnection=class extends PC{constructor(...args:ConstructorParameters<typeof RTCPeerConnection>){super(...args);w.pcs.push(this);}};
  });
  const p=await context.newPage();await p.goto(baseURL);await p.waitForFunction(()=>Boolean((window as any).qa));return p;
}
async function denied(p:Page,url:string,token?:string){
  // Parameters are passed in memory, never URL/storage/traces or evidence.
  return p.evaluate(async({url,token})=>{
    const qa=(window as any).qa;const c=qa.Daily.createCallObject({videoSource:false,startVideoOff:true,audioSource:false});
    let joined=false,rejected=false,timedOut=false,errorType="",description="";
    c.on("error",(event:any)=>{errorType=event.error?.type??"";});
    try{await Promise.race([c.join({url,...(token?{token}:{}),videoSource:false,startVideoOff:true,audioSource:false}),new Promise((_,reject)=>setTimeout(()=>{timedOut=true;reject(new Error("join deadline"));},12000))]);joined=c.meetingState()==="joined-meeting";}
    catch(error){
      rejected=true;
      description=String(error instanceof Error?error.message:error)
        .replace(/[\w-]+\.[\w-]+\.[\w-]+/g,"[redacted]").replace(/https?:\/\/\S+/g,"[url]").replace(/rh-daily-[a-f0-9]{32}-\d+/g,"[room]").slice(0,200);
    }
    finally{await c.destroy();}
    return {denied:!joined&&rejected&&!timedOut,errorType,description};
  },{url,token});
}
test("scoped private tokens join audio-first without screen capture and reject invalid access",async()=>{
  const transport=calcomSqlTransport(db!);
  const mint=(id:string,identity:string)=>issueDailyJoin(transport,org,id,{kind:"member",identity,displayName:"Disposable audio QA"},async()=>{});
  const first=await mint(ids[0]!,"qa-a"),second=await mint(ids[0]!,"qa-b"),other=await mint(ids[1]!,"qa-other");
  if(process.env.DAILY_AUDIO_NEGATIVE_ONLY!=="1"){
  const a=await page(),b=await page();
  for(const [p,credential]of [[a,first],[b,second]] as const){
    await p.evaluate(async credential=>{const w=window as any;w.call=w.qa.createDailyAudioCall(()=>w.capture.violations++);await w.call.join(credential);},credential);
    const persisted=await p.evaluate(token=>[location.href,...Object.values(localStorage),...Object.values(sessionStorage)].some(value=>String(value).includes(token)),credential.token);
    expect(persisted).toBe(false);
  }
  evidence.noCredentialInPageUrlOrWebStorage=true;
  await a.waitForFunction(()=>Object.keys((window as any).call.participants()).length===2,{},{timeout:20000});
  for(const p of [a,b]){
    await p.waitForFunction(()=>Object.entries((window as any).call.participants()).some(([id,participant]:[string,any])=>id!=="local"&&participant.tracks.audio.track?.readyState==="live"),{},{timeout:20000});
  }
  evidence.syntheticTwoPartyAudioTracks=true;
  evidence.joinedParticipants=2;
  evidence.localPermissions=await a.evaluate(()=>{const p=(window as any).call.participants().local;return{owner:p.owner,canSend:[...p.permissions.canSend],canAdmin:p.permissions.canAdmin};});
  expect(evidence.localPermissions).toEqual({owner:false,canSend:["audio","screenVideo"],canAdmin:false});
  // Test a non-owner's attempt to promote permissions through the actual SDK.
  evidence.permissionEscalationDenied=await a.evaluate(async()=>{const raw=(window as any).qa.Daily.getCallInstance();try{raw.updateParticipant("local",{permissions:{canSend:true,canAdmin:true}});}catch{}await new Promise(resolve=>setTimeout(resolve,1500));const p=raw.participants().local;return p.permissions.canSend instanceof Set&&p.permissions.canSend.size===2&&p.permissions.canSend.has("audio")&&p.permissions.canSend.has("screenVideo")&&p.permissions.canAdmin===false;});
  expect(evidence.permissionEscalationDenied).toBe(true);
  evidence.cameraOverrideDenied=await a.evaluate(async()=>{
    const raw=(window as any).qa.Daily.getCallInstance();try{await raw.setLocalVideo(true);}catch{}
    const local=raw.participants().local;return !raw.localVideo()&&!local.tracks.video.track;
  });
  expect(evidence.cameraOverrideDenied).toBe(true);
  for(const p of [a,b])await p.evaluate(async()=>{await(window as any).call.leave();await(window as any).call.destroy();});
  evidence.positiveCapture=await Promise.all([a,b].map(p=>p.evaluate(()=>(window as any).capture)));
  for(const c of evidence.positiveCapture){expect(c.audio).toBeGreaterThan(0);expect(c.video).toBe(0);expect(c.screen).toBe(0);expect(c.violations).toBe(0);}
  }else evidence.partialNegativeOnly=true;
  const negative=await page();
  evidence.anonymousDenied=await denied(negative,other.roomUrl);
  evidence.crossRoomDenied=await denied(negative,other.roomUrl,first.token);
  const parts=first.token.split(".");parts[2]=(parts[2]![0]==="a"?"b":"a")+parts[2]!.slice(1);
  evidence.tamperedDenied=await denied(negative,first.roomUrl,parts.join("."));
  const now=Math.floor(Date.now()/1000);
  const expiredResponse=await dailyRequest("/meeting-tokens",{method:"POST",body:JSON.stringify({properties:{room_name:new URL(first.roomUrl).pathname.slice(1),nbf:now-5,exp:now+5,is_owner:false,start_video_off:true,enable_screenshare:false,permissions:{canSend:["audio"],canAdmin:false}}})});
  expect(expiredResponse.ok).toBe(true);const expired=await expiredResponse.json();
  await new Promise(resolve=>setTimeout(resolve,6000));
  evidence.expiredDenied=await denied(negative,first.roomUrl,expired.token);
  for(const key of ["anonymousDenied","crossRoomDenied","tamperedDenied","expiredDenied"]){
    expect(evidence[key].denied,key).toBe(true);
    expect(["not-allowed","exp-token"],key).toContain(evidence[key].errorType);
  }
  evidence.negativeCapture=await negative.evaluate(()=>(window as any).capture);
  expect(evidence.negativeCapture.video).toBe(0);expect(evidence.negativeCapture.screen).toBe(0);
  evidence.checksPassed=!evidence.partialNegativeOnly;
});
