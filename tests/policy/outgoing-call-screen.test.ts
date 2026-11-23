// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { openPendingMeetingTab } from "@/lib/meetings/pending-tab";
import { openOutgoingCall } from "@/lib/meetings/outgoing-call";
const room={meetingId:"meeting",roomId:"room",jitsiUrl:"unused",displayName:"Mike"};
function tab() {
  return {document:document.implementation.createHTMLDocument(),location:{href:"about:blank"},closed:false,close:vi.fn()};
}
afterEach(()=>vi.restoreAllMocks());

test("caller sees their contact immediately while call creation is still pending",async()=>{
  const pendingTab=tab();vi.spyOn(window,"open").mockReturnValue(pendingTab as unknown as Window);
  let complete!:(value:{ok:true;data:typeof room})=>void;
  const create=vi.fn(()=>new Promise<{ok:true;data:typeof room}>(resolve=>{complete=resolve;}));
  const pending=openOutgoingCall("Rommel Tima",create,"/chats?c=qa");
  expect(pendingTab.document.querySelector("h1")?.textContent).toBe("Calling Rommel Tima…");
  expect(pendingTab.document.querySelector("[role=status] p")?.textContent).toBe("Placing your call…");
  expect(pendingTab.document.title).toBe("Calling · LinkUp");
  expect(pendingTab.document.body.textContent).not.toContain("Connecting to your meeting");
  expect(pendingTab.location.href).toBe("about:blank");
  complete({ok:true,data:room});expect(await pending).toEqual({ok:true});
  expect(pendingTab.location.href).toBe("/meetings/meeting?outgoing=1&returnTo=%2Fchats%3Fc%3Dqa");
});

test("contact names remain text and cannot inject HTML into the call tab",()=>{
  const pendingTab=tab();vi.spyOn(window,"open").mockReturnValue(pendingTab as unknown as Window);
  const name='<img src=x onerror="window.injected=true">';openPendingMeetingTab({calleeName:name});
  expect(pendingTab.document.querySelector("h1")?.textContent).toBe(`Calling ${name}…`);
  expect(pendingTab.document.querySelector("img,script")).toBeNull();
});

test.each(["rejected","failed"])("%s call stops the calling screen and returns the error",async kind=>{
  const pendingTab=tab();vi.spyOn(window,"open").mockReturnValue(pendingTab as unknown as Window);
  const create=kind==="rejected"?vi.fn().mockRejectedValue(new Error("Network")):vi.fn().mockResolvedValue({ok:false,error:"That person is busy."});
  const result=await openOutgoingCall("Rommel",create,"/chats");
  expect(result.ok).toBe(false);expect(result).toHaveProperty("error",expect.any(String));
  expect(pendingTab.close).toHaveBeenCalledOnce();expect(pendingTab.location.href).toBe("about:blank");
});

test("Answer and team meeting placeholders retain their connecting screen",()=>{
  const pendingTab=tab();vi.spyOn(window,"open").mockReturnValue(pendingTab as unknown as Window);
  openPendingMeetingTab();expect(pendingTab.document.querySelector("h1")?.textContent).toBe("Connecting to your meeting…");
});

test("enforces minimum 5-second ringing period before connecting to the meeting URL",async()=>{
  vi.useFakeTimers();
  const pendingTab=tab();vi.spyOn(window,"open").mockReturnValue(pendingTab as unknown as Window);
  const create=vi.fn().mockResolvedValue({ok:true,data:room});
  const pending=openOutgoingCall("RH TEAM",create,"/chats?c=team",{minRingMs:5000});
  await Promise.resolve();
  expect(create).toHaveBeenCalledOnce();
  expect(pendingTab.document.querySelector("h1")?.textContent).toBe("Calling RH TEAM…");
  expect(pendingTab.location.href).toBe("about:blank");
  await vi.advanceTimersByTimeAsync(4900);
  expect(pendingTab.location.href).toBe("about:blank");
  await vi.advanceTimersByTimeAsync(200);
  expect(await pending).toEqual({ok:true});
  expect(pendingTab.location.href).toBe("/meetings/meeting?outgoing=1&returnTo=%2Fchats%3Fc%3Dteam");
  vi.useRealTimers();
});
