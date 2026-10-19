// @vitest-environment jsdom
import React from "react";
import { cleanup,fireEvent,render,screen,waitFor } from "@testing-library/react";
import { afterEach,beforeEach,expect,test,vi } from "vitest";
const state=vi.hoisted(()=>({admit:vi.fn(),refresh:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:state.refresh})}));
vi.mock("next/link",()=>({default:({children,...props}:React.ComponentProps<"a">)=><a {...props}>{children}</a>}));
vi.mock("@/lib/meetings/actions",()=>({updateMeetingStatus:state.admit}));
import { ClientAdmissionControls } from "@/components/meetings/ClientAdmissionControls";
const target={opener:{} as unknown,location:{replace:vi.fn()},close:vi.fn()};
beforeEach(()=>{state.admit.mockReset().mockResolvedValue({ok:true});state.refresh.mockClear();target.location.replace.mockClear();target.close.mockClear();vi.spyOn(window,"open").mockReturnValue(target as unknown as Window);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
test("Admit and Join navigates a separate tab to this booking and refreshes the original app",async()=>{
  render(<ClientAdmissionControls meetingId="correct-meeting" />);
  const original=window.location.href;
  fireEvent.click(screen.getByRole("button",{name:"Admit & Join Meeting"}));
  await waitFor(()=>expect(target.location.replace).toHaveBeenCalledWith("/meetings/correct-meeting"));
  expect(window.open).toHaveBeenCalledWith("about:blank","_blank");
  expect(window.location.href).toBe(original);expect(state.refresh).toHaveBeenCalled();expect(target.opener).toBeNull();
});
test("failed admission closes the placeholder tab without opening a room",async()=>{
  state.admit.mockResolvedValue({ok:false,error:"Access denied"});
  render(<ClientAdmissionControls meetingId="correct-meeting" />);
  fireEvent.click(screen.getByRole("button",{name:"Admit & Join Meeting"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Access denied");
  expect(target.close).toHaveBeenCalled();expect(target.location.replace).not.toHaveBeenCalled();
});
test("blocked popups leave a deliberate new-tab link after successful admission",async()=>{
  vi.mocked(window.open).mockReturnValue(null);
  render(<ClientAdmissionControls meetingId="correct-meeting" />);
  fireEvent.click(screen.getByRole("button",{name:"Admit & Join Meeting"}));
  const link=await screen.findByRole("link",{name:"Client admitted — open meeting"});
  expect(link.getAttribute("href")).toBe("/meetings/correct-meeting");expect(link.getAttribute("target")).toBe("_blank");
});
