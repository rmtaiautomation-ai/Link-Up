import { afterEach,beforeEach,expect,test,vi } from "vitest";
const state=vi.hoisted(()=>({ participant:null as any, handlers:new Map<string,(event?: any)=>void>(), options:null as any,
  join:vi.fn(),leave:vi.fn(),destroy:vi.fn(),audio:vi.fn(),startScreen:vi.fn(),stopScreen:vi.fn(), meetingState:"joined-meeting" }));
vi.mock("@daily-co/daily-js",()=>({default:{createCallObject:(options:unknown)=>{
  state.options=options;
  const call={ on:(event:string,handler:()=>void)=>{state.handlers.set(event,handler);return call;},off:vi.fn(),
    participants:()=>({local:state.participant}),meetingState:()=>state.meetingState,
    join:state.join,leave:state.leave,destroy:state.destroy,setLocalAudio:state.audio,
    startScreenShare:state.startScreen,stopScreenShare:state.stopScreen };
  return call;
}}}));
import { createDailyAudioCall,type DailyJoinCredential } from "@/lib/daily/audio-client";
const credential=():DailyJoinCredential=>({provider:"daily",joinReady:true,
  roomUrl:"https://qa.daily.co/rh-daily-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-1",
  token:"memory-only-test-token",expiresAt:new Date(Date.now()+120000).toISOString()});
beforeEach(()=>{
  state.participant={owner:false,tracks:{audio:{track:{kind:"audio"}},video:{track:null},screenVideo:{track:null}},
    permissions:{canSend:new Set(["audio","screenVideo"]),canAdmin:false}};
  state.handlers.clear();state.options=null;state.join.mockReset().mockResolvedValue(undefined);
  state.leave.mockReset().mockResolvedValue(undefined);state.destroy.mockReset().mockResolvedValue(undefined);
  state.audio.mockReset();state.startScreen.mockReset();state.stopScreen.mockReset();state.meetingState="joined-meeting";
  vi.stubGlobal("navigator",{mediaDevices:{getDisplayMedia:vi.fn()}});
});
afterEach(()=>vi.unstubAllGlobals());
test("camera capture and paid processors remain disabled at creation and join despite caller overrides",async()=>{
  const call=createDailyAudioCall();await call.join({...credential(),videoSource:true,startVideoOff:false} as DailyJoinCredential);
  expect(state.options).toMatchObject({videoSource:false,startVideoOff:true,inputSettings:{audio:{processor:{type:"none"}}}});
  expect(state.join.mock.calls[0]![0]).toMatchObject({videoSource:false,startVideoOff:true,token:"memory-only-test-token"});
  expect(state.join.mock.calls[0]![0].url).not.toContain("token");
  expect(call).not.toHaveProperty("setLocalVideo");expect(state.startScreen).not.toHaveBeenCalled();
});
test.each(["video","screenVideo","screenAudio","customVideo","customAudio"])("unexpected local %s stops capture and leaves",async key=>{
  const stop=vi.fn(),violation=vi.fn();const call=createDailyAudioCall(violation);
  state.participant.tracks[key]={track:{kind:"video",stop}};
  await expect(call.join(credential())).rejects.toThrow("audio meeting");expect(stop).toHaveBeenCalled();
  expect(state.leave).toHaveBeenCalledTimes(1);expect(violation).toHaveBeenCalledTimes(1);
});
test.each(["owner","send","admin"])("unexpected %s permission ends the call",async field=>{
  const call=createDailyAudioCall();
  if(field==="owner")state.participant.owner=true;
  if(field==="send")state.participant.permissions.canSend=true;
  if(field==="admin")state.participant.permissions.canAdmin=new Set(["participants"]);
  await expect(call.join(credential())).rejects.toThrow("audio meeting");expect(state.leave).toHaveBeenCalled();
});
test("permission changes after joining trigger the same guard",async()=>{
  const call=createDailyAudioCall();await call.join(credential());
  state.participant.permissions.canSend=new Set(["audio","video"]);state.handlers.get("participant-updated")!();
  expect(state.leave).toHaveBeenCalledTimes(1);
});
test("a failing UI callback cannot block leaving after a policy violation",async()=>{
  const call=createDailyAudioCall(()=>{throw new Error("broken UI callback");});
  state.participant.owner=true;
  await expect(call.join(credential())).rejects.toThrow("audio meeting");expect(state.leave).toHaveBeenCalledTimes(1);
});
test.each(["expired","long","invalidUrl","queryToken"])("%s credentials never reach the SDK",async field=>{
  const input=credential();if(field==="expired")input.expiresAt=new Date(Date.now()-1000).toISOString();
  if(field==="long")input.expiresAt=new Date(Date.now()+3600000).toISOString();
  if(field==="invalidUrl")input.roomUrl="https://foreign.example/room";if(field==="queryToken")input.roomUrl+="?t=secret";
  await expect(createDailyAudioCall().join(input)).rejects.toThrow("Fresh meeting access");expect(state.join).not.toHaveBeenCalled();
});
test("SDK errors are normalized without exposing a credential",async()=>{
  state.join.mockRejectedValue(new Error("secret-token-provider-error"));
  await expect(createDailyAudioCall().join(credential())).rejects.toThrow("Could not join the audio meeting");
});

test("screen sharing is never started by joining and starts only through the explicit adapter action",async()=>{
  const violation=vi.fn(),call=createDailyAudioCall(violation);await call.join(credential());
  expect(call.canShareScreen()).toBe(true);expect(state.startScreen).not.toHaveBeenCalled();
  call.startScreenShare();call.startScreenShare();
  expect(state.startScreen).toHaveBeenCalledOnce();
  expect(state.startScreen).toHaveBeenCalledWith({displayMediaOptions:{video:true,audio:false,systemAudio:"exclude"}});
  const stop=vi.fn();state.participant.tracks.screenVideo={track:{kind:"video",stop}};
  state.handlers.get("track-started")!();expect(violation).not.toHaveBeenCalled();expect(state.leave).not.toHaveBeenCalled();
  call.stopScreenShare();expect(stop).toHaveBeenCalled();expect(state.stopScreen).toHaveBeenCalledOnce();
  expect(state.leave).not.toHaveBeenCalled();
});

test.each(["video","screenAudio","customVideo","customAudio"])("sharing a screen never permits local %s",async key=>{
  const violation=vi.fn(),call=createDailyAudioCall(violation);await call.join(credential());call.startScreenShare();
  const stop=vi.fn();state.participant.tracks[key]={track:{kind:key==="screenAudio"?"audio":"video",stop}};
  state.handlers.get("track-started")!();expect(stop).toHaveBeenCalled();expect(violation).toHaveBeenCalledOnce();
  expect(state.leave).toHaveBeenCalledOnce();
});

test.each(["local-screen-share-canceled","local-screen-share-stopped","nonfatal-error"])("%s permits deliberate retry without disconnecting audio",async event=>{
  const call=createDailyAudioCall();await call.join(credential());call.startScreenShare();state.handlers.get(event)!({type:"screen-share-error"});call.startScreenShare();
  expect(state.startScreen).toHaveBeenCalledTimes(2);expect(state.leave).not.toHaveBeenCalled();
});

test.each(["leave","destroy"] as const)("%s stops local screen tracks even when SDK stop fails",async method=>{
  const call=createDailyAudioCall();await call.join(credential());call.startScreenShare();
  const stop=vi.fn();state.participant.tracks.screenVideo={track:{stop}};state.stopScreen.mockImplementation(()=>{throw Error("stop failed");});
  await call[method]();expect(stop).toHaveBeenCalled();expect(state[method]).toHaveBeenCalledOnce();expect(call.canShareScreen()).toBe(false);
});

test("remote departure stops lingering local screen capture",async()=>{
  const call=createDailyAudioCall();await call.join(credential());call.startScreenShare();
  const stop=vi.fn();state.participant.tracks.screenVideo={persistentTrack:{stop}};state.handlers.get("left-meeting")!();
  expect(stop).toHaveBeenCalled();expect(call.canShareScreen()).toBe(false);
});

test.each(["browser","notJoined","legacyAudioOnly"])("%s cannot initiate screen capture",async condition=>{
  const call=createDailyAudioCall();await call.join(credential());
  if(condition==="browser")vi.stubGlobal("navigator",{});
  if(condition==="notJoined")state.meetingState="joining-meeting";
  if(condition==="legacyAudioOnly")state.participant.permissions.canSend=new Set(["audio"]);
  expect(call.canShareScreen()).toBe(false);expect(()=>call.startScreenShare()).toThrow("unavailable");expect(state.startScreen).not.toHaveBeenCalled();
});

test("synchronous picker failure is sanitized and a later explicit retry is possible",async()=>{
  const call=createDailyAudioCall();await call.join(credential());state.startScreen.mockImplementationOnce(()=>{throw Error("secret provider detail");});
  expect(()=>call.startScreenShare()).toThrow("Could not start screen sharing");call.startScreenShare();expect(state.startScreen).toHaveBeenCalledTimes(2);
  expect(state.leave).not.toHaveBeenCalled();
});
