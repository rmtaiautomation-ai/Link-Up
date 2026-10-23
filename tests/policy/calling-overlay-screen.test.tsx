// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
const state=vi.hoisted(()=>({resolve:undefined as undefined|((value:unknown)=>void),query:""}));
vi.mock("next/navigation",()=>({useRouter:()=>({replace:vi.fn()}),useSearchParams:()=>new URLSearchParams(state.query)}));
vi.mock("@/lib/meetings/actions",()=>({cancelCall:vi.fn(),missCall:vi.fn()}));
vi.mock("@/lib/supabase/client",()=>({createClient:()=>{
  const q={select:()=>q,eq:()=>q,maybeSingle:()=>new Promise(resolve=>{state.resolve=resolve;})};
  const channel={on:()=>channel,subscribe:()=>channel};
  return {from:()=>q,channel:()=>channel,removeChannel:vi.fn()};
}}));
import { CallingOverlay } from "@/components/meetings/CallingOverlay";
import { MeetingOpening } from "@/components/meetings/MeetingOpening";
beforeEach(()=>{vi.stubGlobal("React",React);state.query="";});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

test("caller remains on a calling view while authorized signal details load",async()=>{
  render(<CallingOverlay meetingId="qa" />);
  expect(screen.getByRole("status").textContent).toContain("Calling…");
  expect(screen.queryByText("Waiting for answer...")).toBeNull();
  await act(async()=>state.resolve?.({data:{id:"signal",status:"ringing",created_at:new Date().toISOString(),callee:{full_name:"Rommel"}}}));
  expect(screen.getByText("Calling Rommel...")).toBeTruthy();
  expect(screen.getByText("Waiting for answer...")).toBeTruthy();
});

test("an already answered signal clears the calling view",async()=>{
  render(<CallingOverlay meetingId="qa" />);
  await act(async()=>state.resolve?.({data:{id:"signal",status:"answered",callee:{full_name:"Rommel"}}}));
  expect(screen.queryByText(/Calling/)).toBeNull();
});

test("outgoing route loading keeps the calling screen; other entry keeps connecting",()=>{
  state.query="outgoing=1";const view=render(<MeetingOpening />);
  expect(screen.getByText("Calling…")).toBeTruthy();expect(screen.queryByText("Connecting to your meeting…")).toBeNull();
  state.query="";view.rerender(<MeetingOpening />);
  expect(screen.getByText("Connecting to your meeting…")).toBeTruthy();
});

test("an unavailable signal shows an error instead of an endless calling view",async()=>{
  render(<CallingOverlay meetingId="qa" />);
  await act(async()=>state.resolve?.({data:null,error:{}}));
  expect(screen.getByRole("alert").textContent).toContain("Could not load this call");
  expect(screen.queryByText("Calling…")).toBeNull();
});
