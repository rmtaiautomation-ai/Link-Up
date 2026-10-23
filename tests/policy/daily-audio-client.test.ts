import { beforeEach,expect,test,vi } from "vitest";
const state=vi.hoisted(()=>({ participant:null as any, handlers:new Map<string,()=>void>(), options:null as any,
  join:vi.fn(),leave:vi.fn(),destroy:vi.fn(),audio:vi.fn(), meetingState:"joined-meeting" }));
vi.mock("@daily-co/daily-js",()=>({default:{createCallObject:(options:unknown)=>{
  state.options=options;
  const call={ on:(event:string,handler:()=>void)=>{state.handlers.set(event,handler);return call;},off:vi.fn(),
    participants:()=>({local:state.participant}),meetingState:()=>state.meetingState,
    join:state.join,leave:state.leave,destroy:state.destroy,setLocalAudio:state.audio };
  return call;
}}}));
import { createDailyAudioCall,type DailyJoinCredential } from "@/lib/daily/audio-client";
const credential=():DailyJoinCredential=>({provider:"daily",joinReady:true,
  roomUrl:"https://qa.daily.co/rh-daily-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-1",
  token:"memory-only-test-token",expiresAt:new Date(Date.now()+120000).toISOString()});
beforeEach(()=>{
  state.participant={owner:false,tracks:{audio:{track:{kind:"audio"}},video:{track:null},screenVideo:{track:null}},
    permissions:{canSend:new Set(["audio"]),canAdmin:false}};
  state.handlers.clear();state.options=null;state.join.mockReset().mockResolvedValue(undefined);
  state.leave.mockReset().mockResolvedValue(undefined);state.destroy.mockReset().mockResolvedValue(undefined);
  state.audio.mockReset();state.meetingState="joined-meeting";
});
test("camera capture and paid processors remain disabled at creation and join despite caller overrides",async()=>{
  const call=createDailyAudioCall();await call.join({...credential(),videoSource:true,startVideoOff:false} as DailyJoinCredential);
  expect(state.options).toMatchObject({videoSource:false,startVideoOff:true,inputSettings:{audio:{processor:{type:"none"}}}});
  expect(state.join.mock.calls[0]![0]).toMatchObject({videoSource:false,startVideoOff:true,token:"memory-only-test-token"});
  expect(state.join.mock.calls[0]![0].url).not.toContain("token");
  expect(call).not.toHaveProperty("setLocalVideo");expect(call).not.toHaveProperty("startScreenShare");
});
test.each(["video","screenVideo","screenAudio","customVideo"])("unexpected local %s stops capture and leaves",async key=>{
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
