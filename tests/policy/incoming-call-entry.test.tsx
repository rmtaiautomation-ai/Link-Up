// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const state=vi.hoisted(()=>({answer:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn()})}));
vi.mock("@/lib/meetings/actions",()=>({answerCall:state.answer,declineCall:vi.fn(),missCall:vi.fn()}));
vi.mock("@/lib/audio",()=>({setupAudioUnlock:vi.fn()}));
vi.mock("@/lib/daily/preload",()=>({preloadDailyAudio:vi.fn()}));
vi.mock("@/lib/supabase/client",()=>({createClient:()=>{
  const channel={on:()=>channel,subscribe:()=>channel};
  return {channel:()=>channel,removeChannel:vi.fn()};
}}));
import { IncomingCallBanner } from "@/components/meetings/IncomingCallBanner";
const signal=()=>({id:"signal",meetingId:"meeting",callerId:"caller",calleeId:"viewer",status:"ringing" as const,
  createdAt:new Date().toISOString(),respondedAt:null,callerName:"Mike",callerAvatarUrl:null,calleeName:null});
const pendingTab=()=>({document:{write:vi.fn(),close:vi.fn()},location:{href:"about:blank"},closed:false,close:vi.fn()});
beforeEach(()=>{
  vi.stubGlobal("React",React);state.answer.mockReset();
  vi.stubGlobal("Audio",class {loop=false;volume=1;currentTime=0;paused=false;play=vi.fn().mockResolvedValue(undefined);pause=vi.fn();});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});

test("Answer immediately shows feedback, opens one loading tab and navigates only after acceptance",async()=>{
  let finish!: (value:unknown)=>void;
  state.answer.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const tab=pendingTab(),open=vi.spyOn(window,"open").mockReturnValue(tab as unknown as Window);
  render(<IncomingCallBanner viewerId="viewer" initialCalls={[signal()]} />);
  const button=screen.getByRole("button",{name:"Answer"});
  fireEvent.click(button);fireEvent.click(button);
  expect(screen.getByRole("button",{name:"Answering…"}).hasAttribute("disabled")).toBe(true);
  expect(open).toHaveBeenCalledOnce();expect(state.answer).toHaveBeenCalledOnce();
  expect(tab.document.write.mock.calls[0]![0]).toContain('role="status"');
  expect(tab.document.write.mock.calls[0]![0]).toContain("Connecting to your meeting");
  expect(tab.location.href).toBe("about:blank");
  await act(async()=>finish({ok:true,data:{}}));
  expect(tab.location.href).toBe("/meetings/meeting");
});

test("answer transport failure closes the loading tab and offers an actionable retry",async()=>{
  state.answer.mockRejectedValue(new Error("Network unavailable"));
  const tab=pendingTab();vi.spyOn(window,"open").mockReturnValue(tab as unknown as Window);
  render(<IncomingCallBanner viewerId="viewer" initialCalls={[signal()]} />);
  fireEvent.click(screen.getByRole("button",{name:"Answer"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Check your connection");
  expect(tab.close).toHaveBeenCalledOnce();
  await waitFor(()=>expect(screen.getByRole("button",{name:"Answer"}).hasAttribute("disabled")).toBe(false));
});
