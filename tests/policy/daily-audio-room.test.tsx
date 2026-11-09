// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const state = vi.hoisted(() => ({ handlers: new Map<string, (event?: any) => void>(), join: vi.fn(), leave: vi.fn(), destroy: vi.fn(), muted: vi.fn(), create: vi.fn(),
  canShare:vi.fn(),startShare:vi.fn(),stopShare:vi.fn(),participants:{} as Record<string,any> }));
vi.mock("@/lib/daily/audio-client", () => ({ createDailyAudioCall: () => {
  state.create(); return { join: state.join, leave: state.leave, destroy: state.destroy, setMuted: state.muted,
    canShareScreen:state.canShare,startScreenShare:state.startShare,stopScreenShare:state.stopShare,
    participants: () => state.participants, on: (event: string, callback: () => void) => state.handlers.set(event, callback),
    off: (event: string) => state.handlers.delete(event) };
} }));
import { DailyAudioRoom } from "@/components/meetings/DailyAudioRoom";
beforeEach(() => {
  vi.stubGlobal("React", React); state.handlers.clear();
  for (const mock of [state.join, state.leave, state.destroy, state.muted, state.create,state.canShare,state.startShare,state.stopShare]) mock.mockReset();
  state.join.mockResolvedValue(undefined); state.leave.mockResolvedValue(undefined); state.destroy.mockResolvedValue(undefined);
  state.canShare.mockReturnValue(true);state.participants={};
  vi.spyOn(HTMLMediaElement.prototype,"play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype,"pause").mockImplementation(()=>{});
  vi.stubGlobal("MediaStream",class{constructor(public tracks:unknown[]) {}});
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, json: async () => ({ provider: "daily", joinReady: true, token: "private-test-token" }) }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const props = () => ({ endpoint: "/api/meetings/qa/conference", onLeave: vi.fn(), onJoined: vi.fn(), onDisconnected: vi.fn() });
async function join() { fireEvent.click(screen.getByRole("button", { name: "Join audio meeting" })); await waitFor(() => expect(state.join).toHaveBeenCalledOnce()); }
test("opening the tab requests neither credentials nor media and offers no camera or sharing controls", () => {
  render(<DailyAudioRoom {...props()} />); expect(fetch).not.toHaveBeenCalled(); expect(state.create).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /camera|video|share/i })).toBeNull();
});
test("only the provider joined event reports activity; microphone toggles stay audio-only", async () => {
  const p = props(); render(<DailyAudioRoom {...p} />); await join(); expect(p.onJoined).not.toHaveBeenCalled();
  fireEvent(window, new Event("noop")); state.handlers.get("joined-meeting")!();
  await waitFor(() => expect(screen.getByText("Connected")).toBeTruthy()); expect(p.onJoined).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Mute microphone" })); expect(state.muted).toHaveBeenCalledWith(true);
  expect(fetch).toHaveBeenCalledWith(p.endpoint, expect.objectContaining({ method: "POST", cache: "no-store", redirect: "error", body: "{}" }));
});
test("disabled tokens or denied access never start the SDK and never fall back to Jitsi", async () => {
  vi.mocked(fetch).mockResolvedValue({ status: 202 } as Response); const p = props(); render(<DailyAudioRoom {...p} />); fireEvent.click(screen.getByText("Join audio meeting"));
  await screen.findByRole("alert"); expect(state.create).not.toHaveBeenCalled(); expect(p.onJoined).not.toHaveBeenCalled();
});
test("network/provider error requires a deliberate rejoin with fresh credentials", async () => {
  const p = props(); render(<DailyAudioRoom {...p} />); await join(); state.handlers.get("error")!();
  await screen.findByRole("alert"); expect(p.onDisconnected).toHaveBeenCalled(); expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Try again")); await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(state.destroy).toHaveBeenCalled();
});
test("unmount removes listeners and destroys the call", async () => {
  const view = render(<DailyAudioRoom {...props()} />); await join(); view.unmount();
  await waitFor(() => expect(state.destroy).toHaveBeenCalledOnce()); expect(state.handlers.size).toBe(0);
});
test("failed authorized End keeps the meeting mounted and reports a retryable error", async () => {
  const end = vi.fn().mockResolvedValue(false), p = props(); render(<DailyAudioRoom {...p} controls={{ isHost: true, onEndMeeting: end }} />);
  fireEvent.click(screen.getByText("End meeting")); await screen.findByRole("alert"); expect(p.onLeave).not.toHaveBeenCalled();
});
test("accepted call starts audio without a second click and rerenders do not join twice", async () => {
  const p=props(),view=render(<DailyAudioRoom {...p} autoJoin />);
  await waitFor(()=>expect(state.join).toHaveBeenCalledOnce());expect(p.onJoined).not.toHaveBeenCalled();
  view.rerender(<DailyAudioRoom {...p} autoJoin />);expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button",{name:"Join audio meeting"})).toBeNull();
});

test("connecting screen waits for the actual provider event and shows slow-connection guidance", async () => {
  vi.useFakeTimers();
  const p=props(); render(<DailyAudioRoom {...p} autoJoin />);
  await act(async()=>{ await Promise.resolve(); });
  expect(screen.getByRole("status").textContent).toContain("Connecting to your meeting");
  expect(screen.queryByRole("list",{name:"Participants"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Mute microphone"})).toBeNull();
  await act(async()=>{vi.advanceTimersByTime(10_000);});
  expect(screen.getByRole("status").textContent).toContain("Still connecting");
  expect(p.onJoined).not.toHaveBeenCalled();
  act(()=>state.handlers.get("joined-meeting")!());
  expect(screen.getByText("Connected")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Mute microphone"})).toBeTruthy();
  await act(async()=>{vi.advanceTimersByTime(20_000);});
  expect(screen.queryByText("Still connecting…")).toBeNull();
});

test("leaving while credentials are pending aborts entry before creating a call", async () => {
  let finish!: (value: Response) => void;
  vi.mocked(fetch).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const p=props(), view=render(<DailyAudioRoom {...p} autoJoin />);
  const signal=vi.mocked(fetch).mock.calls[0]![1]?.signal;
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async()=>{finish({status:200,json:async()=>({})} as Response);});
  expect(state.create).not.toHaveBeenCalled();
});

test("stalled connection becomes retryable and ignores late provider success", async () => {
  vi.useFakeTimers(); const p=props(); render(<DailyAudioRoom {...p} autoJoin />);
  await act(async()=>{await Promise.resolve();});
  await act(async()=>{vi.advanceTimersByTime(45_000);});
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Try again"})).toBeTruthy();
  act(()=>state.handlers.get("joined-meeting")!());
  expect(p.onJoined).not.toHaveBeenCalled();
  expect(screen.queryByText("Connected")).toBeNull();
});
test("ringing to answered transition starts audio once", async () => {
  const p=props(),view=render(<DailyAudioRoom {...p} autoJoin={false} />);expect(fetch).not.toHaveBeenCalled();
  view.rerender(<DailyAudioRoom {...p} autoJoin />);await waitFor(()=>expect(state.join).toHaveBeenCalledOnce());
});
test("failed automatic entry requires a manual retry rather than an automatic retry loop", async () => {
  const p=props();vi.mocked(fetch).mockRejectedValueOnce(new Error("Microphone or network unavailable"));
  render(<DailyAudioRoom {...p} autoJoin />);await screen.findByRole("alert");expect(fetch).toHaveBeenCalledTimes(1);expect(state.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Try again"}));await waitFor(()=>expect(state.join).toHaveBeenCalledOnce());expect(fetch).toHaveBeenCalledTimes(2);
});

const participant=(name:string,local=false,track?:any)=>({session_id:name,user_name:name,local,
  tracks:{audio:{},video:{},screenAudio:{},screenVideo:track?{state:"playable",persistentTrack:track}:{state:"off"}}});
const videoTrack=()=>({kind:"video",readyState:"live",stop:vi.fn()});
async function connect(){await join();act(()=>state.handlers.get("joined-meeting")!());}

test("joined host and guest can share explicitly without automatic screen capture",async()=>{
  const view=render(<DailyAudioRoom {...props()} />);await connect();
  expect(state.startShare).not.toHaveBeenCalled();
  const share=screen.getByRole("button",{name:"Share screen"});expect(share.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(share);fireEvent.click(share);expect(state.startShare).toHaveBeenCalledOnce();
  expect(screen.getByText(/Choose a screen or window/)).toBeTruthy();
  act(()=>state.handlers.get("local-screen-share-started")!());
  expect(screen.getByRole("button",{name:"Stop sharing"}).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button",{name:"Stop sharing"}));expect(state.stopShare).toHaveBeenCalledOnce();
  act(()=>state.handlers.get("local-screen-share-stopped")!());
  expect(screen.getByRole("button",{name:"Share screen"})).toBeTruthy();
  view.rerender(<DailyAudioRoom {...props()} controls={{isHost:true,onEndMeeting:vi.fn()}} />);
  expect(screen.getByRole("button",{name:"Share screen"})).toBeTruthy();
});

test("canceling the screen picker permits retry without leaving or muting audio",async()=>{
  render(<DailyAudioRoom {...props()} />);await connect();fireEvent.click(screen.getByRole("button",{name:"Share screen"}));
  act(()=>state.handlers.get("local-screen-share-canceled")!());
  expect(screen.queryByText(/Choose a screen or window/)).toBeNull();expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Share screen"}));expect(state.startShare).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button",{name:"Mute microphone"}));expect(state.muted).toHaveBeenCalledWith(true);
  expect(state.leave).not.toHaveBeenCalled();
});

test("screen-share errors are sanitized and do not disconnect the audio call",async()=>{
  const p=props();render(<DailyAudioRoom {...p} />);await connect();fireEvent.click(screen.getByRole("button",{name:"Share screen"}));
  act(()=>state.handlers.get("nonfatal-error")!({action:"nonfatal-error",type:"screen-share-error",errorMsg:"secret provider message"}));
  expect(screen.getByRole("alert").textContent).toContain("Could not share your screen");
  expect(screen.getByRole("alert").textContent).not.toContain("secret provider message");
  expect(screen.getByText("Connected")).toBeTruthy();expect(state.leave).not.toHaveBeenCalled();expect(p.onDisconnected).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Share screen"}));expect(state.startShare).toHaveBeenCalledTimes(2);
});

test.each(["start","stop"])("synchronous share %s failure leaves a retryable control",async action=>{
  render(<DailyAudioRoom {...props()} />);await connect();
  if(action==="stop")act(()=>state.handlers.get("local-screen-share-started")!());
  const method=action==="start"?state.startShare:state.stopShare;
  method.mockImplementationOnce(()=>{throw Error("secret error");});
  fireEvent.click(screen.getByRole("button",{name:action==="start"?"Share screen":"Stop sharing"}));
  expect(screen.getByRole("alert")).toBeTruthy();expect(state.leave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:action==="start"?"Share screen":"Stop sharing"}));expect(method).toHaveBeenCalledTimes(2);
});

test("unsupported sharing keeps the call usable and still displays remote screens",async()=>{
  state.canShare.mockReturnValue(false);const track=videoTrack();state.participants={remote:participant("Rommel",false,track)};
  render(<DailyAudioRoom {...props()} />);await connect();
  expect((screen.getByRole("button",{name:"Share screen"}) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("figure",{name:"Shared screen from Rommel"})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Mute microphone"}));expect(state.muted).toHaveBeenCalledWith(true);
  expect(state.startShare).not.toHaveBeenCalled();expect(track.stop).not.toHaveBeenCalled();
});

test("shared video updates without remounting microphone audio or stopping the remote track",async()=>{
  const first=videoTrack(),second=videoTrack();state.participants={remote:participant("Rommel")};
  state.participants.remote.tracks.audio={persistentTrack:{kind:"audio",readyState:"live"}};
  const view=render(<DailyAudioRoom {...props()} />);await connect();const microphone=view.container.querySelector("audio");
  state.participants.remote.tracks.screenVideo={state:"playable",persistentTrack:first};
  act(()=>state.handlers.get("track-started")!());
  const video=screen.getByLabelText("Rommel’s shared screen") as HTMLVideoElement;
  expect((video.srcObject as any).tracks).toEqual([first]);expect(video.muted).toBe(true);expect(video.playsInline).toBe(true);
  state.participants.remote.tracks.screenVideo={state:"playable",persistentTrack:second};act(()=>state.handlers.get("participant-updated")!());
  expect((video.srcObject as any).tracks).toEqual([second]);expect(first.stop).not.toHaveBeenCalled();
  state.participants.remote.tracks.screenVideo={state:"off",persistentTrack:second};act(()=>state.handlers.get("track-stopped")!());
  expect(screen.queryByRole("figure")).toBeNull();expect(video.srcObject).toBeNull();
  expect(view.container.querySelector("audio")).toBe(microphone);expect(second.stop).not.toHaveBeenCalled();
});

test("own preview and multiple remote shares render independently, then clear on departure",async()=>{
  state.participants={local:participant("Mike",true,videoTrack()),remote:participant("Rommel",false,videoTrack())};
  const p=props();render(<DailyAudioRoom {...p} />);await connect();
  expect(screen.getAllByRole("figure")).toHaveLength(2);expect(screen.getByRole("figure",{name:"Your shared screen"})).toBeTruthy();
  delete state.participants.remote;act(()=>state.handlers.get("participant-left")!());expect(screen.getAllByRole("figure")).toHaveLength(1);
  act(()=>state.handlers.get("left-meeting")!());expect(screen.queryByRole("figure")).toBeNull();expect(screen.queryByRole("button",{name:"Stop sharing"})).toBeNull();
  expect(p.onDisconnected).toHaveBeenCalled();
});

test("blocked video autoplay offers manual recovery",async()=>{
  vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(Error("autoplay blocked"));
  state.participants={remote:participant("Rommel",false,videoTrack())};render(<DailyAudioRoom {...props()} />);await connect();
  const play=await screen.findByRole("button",{name:"View shared screen"});fireEvent.click(play);
  await waitFor(()=>expect(screen.queryByRole("button",{name:"View shared screen"})).toBeNull());
});

test("host confirms removing only a remote participant without leaving the audio call",async()=>{
 state.participants={local:participant("Host",true),remote:participant("Guest",false)};
 const p=props();render(<DailyAudioRoom {...p} controls={{isHost:true,onEndMeeting:vi.fn(),removeParticipantEndpoint:"/api/meetings/qa/participants/remove"}}/>);await connect();
 expect(screen.queryByRole("button",{name:"Remove Host"})).toBeNull();
 const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
 vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>({ok:true})} as Response);
 fireEvent.click(screen.getByRole("button",{name:"Remove Guest"}));
 await waitFor(()=>expect(fetch).toHaveBeenLastCalledWith("/api/meetings/qa/participants/remove",expect.objectContaining({body:JSON.stringify({sessionId:state.participants.remote.session_id}),credentials:"same-origin"})));
 expect(confirm).toHaveBeenCalledOnce();expect(state.leave).not.toHaveBeenCalled();expect(screen.getByText("Connected")).toBeTruthy();
});
test("nonhost never receives participant removal controls",async()=>{
 state.participants={remote:participant("Guest",false)};render(<DailyAudioRoom {...props()} controls={{isHost:false,onEndMeeting:vi.fn(),removeParticipantEndpoint:"/remove"}}/>);await connect();expect(screen.queryByRole("button",{name:"Remove Guest"})).toBeNull();
});
test("canceling removal sends no moderation request",async()=>{
 state.participants={remote:participant("Guest",false)};render(<DailyAudioRoom {...props()} controls={{isHost:true,onEndMeeting:vi.fn(),removeParticipantEndpoint:"/remove"}}/>);await connect();vi.spyOn(window,"confirm").mockReturnValue(false);const calls=vi.mocked(fetch).mock.calls.length;fireEvent.click(screen.getByRole("button",{name:"Remove Guest"}));expect(fetch).toHaveBeenCalledTimes(calls);expect(state.leave).not.toHaveBeenCalled();
});
