// @vitest-environment jsdom
import React from "react";
import {cleanup,render,screen} from "@testing-library/react";
import {afterEach,expect,test,vi} from "vitest";
import type { Meeting } from "@/lib/meetings/types";
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}));
vi.mock("next/link",()=>({default:({children,...props}:React.ComponentProps<"a">)=><a {...props}>{children}</a>}));
vi.mock("@/components/accessibility/ReadAloud",()=>({ReadAloudButton:()=>null}));
import {ClientMeetingCard} from "@/app/(app)/meetings/ClientMeetingCard";
afterEach(cleanup);
function card(status:Meeting["status"],past=false,fresh=false) {
  const meeting:Meeting & {clientName:string;clientCompany:string;canManage:boolean}={
    id:"qa-meeting",orgId:"qa-org",title:"QA appointment",roomId:"qa-room",meetingType:"client",hostId:"qa-host",teamId:null,
    status,startedAt:null,endedAt:null,durationSeconds:null,createdAt:new Date().toISOString(),
    startsAt:new Date(Date.now()-3600000).toISOString(),endsAt:new Date(Date.now()+(past?-60000:3600000)).toISOString(),
    lastActivityAt:fresh?new Date(Date.now()-30000).toISOString():null,
    clientName:"QA client",clientCompany:"QA company",canManage:true,
  };
  render(<ClientMeetingCard meeting={meeting} />);
}
test.each(["scheduled","waiting","in_progress"] as const)("expired %s card is Past and cannot admit or join",status=>{
  card(status,true);
  expect(screen.getAllByText(/^past$/i).length).toBeGreaterThan(0);
  expect(screen.queryByRole("link",{name:"Join Meeting"})).toBeNull();
  expect(screen.queryByRole("button",{name:"Admit Client"})).toBeNull();
});
test("waiting card exposes admission controls for its authorized manager",()=>{
  card("waiting");expect(screen.getByRole("button",{name:"Admit Client"})).toBeDefined();
});
test("fresh overrunning active card opens the correct room in a separate tab",()=>{
  card("in_progress",true,true);
  const link=screen.getByRole("link",{name:"Join Meeting"});
  expect(link.getAttribute("target")).toBe("_blank");expect(link.getAttribute("href")).toBe("/meetings/qa-meeting");
});
test("ended card cannot admit or join",()=>{
  card("ended");expect(screen.getAllByText(/^ended$/i).length).toBeGreaterThan(0);
  expect(screen.queryByRole("link",{name:"Join Meeting"})).toBeNull();
});
