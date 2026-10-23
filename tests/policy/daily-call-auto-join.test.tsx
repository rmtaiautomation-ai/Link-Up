// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
const state=vi.hoisted(()=>({update:undefined as undefined|((payload:unknown)=>void)}));
vi.mock("next/navigation",()=>({useRouter:()=>({replace:vi.fn()}),useSearchParams:()=>new URLSearchParams()}));
vi.mock("@/lib/meetings/actions",()=>({endMeeting:vi.fn(),recordMeetingActivity:vi.fn(),sweepStaleSignals:vi.fn()}));
vi.mock("@/components/meetings/useConferenceActivity",()=>({useConferenceActivity:()=>({onJoined:vi.fn(),onDisconnected:vi.fn(),activityError:false})}));
vi.mock("@/components/meetings/CallingOverlay",()=>({CallingOverlay:()=>null}));
vi.mock("@/components/meetings/MeetingRoom",()=>({MeetingRoom:({dailyAutoJoin}:{dailyAutoJoin:boolean})=><div data-testid="room" data-auto={String(dailyAutoJoin)} />}));
vi.mock("@/lib/supabase/client",()=>({createClient:()=>{const channel={on:(_event:unknown,_filter:unknown,callback:(payload:unknown)=>void)=>{state.update=callback;return channel;},subscribe:()=>channel};return{channel:()=>channel,removeChannel:vi.fn()};}}));
import { MeetingPageClient } from "@/app/(app)/meetings/[meetingId]/MeetingPageClient";
const props={dailyEndpoint:"/api/meetings/qa/conference",meetingId:"qa",roomId:"qa",displayName:"QA",email:"qa@example.com",isHost:true};
afterEach(cleanup);
test("caller waits for accepted meeting state before automatic audio entry",()=>{
  render(<MeetingPageClient {...props} meetingType="call" meetingStatus="ringing" />);
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("false");
  act(()=>state.update?.({new:{status:"active",ended_at:null}}));
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("true");
});
test("callee arriving after Answer enters automatically",()=>{
  render(<MeetingPageClient {...props} isHost={false} meetingType="call" meetingStatus="active" />);
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("true");
});
test.each(["team_meeting","instant"])("%s Start/Join enters automatically for host and member",meetingType=>{
  const view=render(<MeetingPageClient {...props} meetingType={meetingType} meetingStatus="active" />);
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("true");
  view.rerender(<MeetingPageClient {...props} isHost={false} meetingType={meetingType} meetingStatus="active" />);
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("true");
});

test.each(["scheduled","waiting","ringing"])("team meeting in %s state does not start audio",meetingStatus=>{
  render(<MeetingPageClient {...props} meetingType="team_meeting" meetingStatus={meetingStatus} />);
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("false");
});

test("client retains its existing join behavior",()=>{
  const meetingType="client";
  render(<MeetingPageClient {...props} meetingType={meetingType} meetingStatus="active" />);
  expect(screen.getByTestId("room").getAttribute("data-auto")).toBe("false");
});
test.each(["declined","cancelled","missed","ended"])("%s call unmounts audio without starting entry",status=>{
  render(<MeetingPageClient {...props} meetingType="call" meetingStatus="ringing" />);
  act(()=>state.update?.({new:{status,ended_at:new Date().toISOString()}}));
  expect(screen.queryByTestId("room")).toBeNull();
});
