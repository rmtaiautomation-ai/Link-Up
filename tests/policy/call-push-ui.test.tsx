// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CallNotifications } from "@/components/pwa/CallNotifications";
const key=`B${"A".repeat(86)}`;
let subscription: any, registration: any, permission: ReturnType<typeof vi.fn>, workerVersion: number;
let post = vi.fn<(body: unknown) => Promise<{ enabled: boolean }>>();
beforeEach(() => {
  workerVersion=1;
  subscription={ endpoint:"https://fcm.googleapis.com/fcm/send/device", options:{}, toJSON:()=>({endpoint:"https://fcm.googleapis.com/fcm/send/device",keys:{p256dh:key,auth:"A".repeat(22)}}),unsubscribe:vi.fn().mockResolvedValue(true) };
  registration={ active:{postMessage:(_data:unknown,ports:any[])=>ports[0].reply({version:workerVersion})},pushManager:{getSubscription:vi.fn().mockResolvedValue(null),subscribe:vi.fn().mockResolvedValue(subscription)},getNotifications:vi.fn().mockResolvedValue([]) };
  Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{getRegistration:vi.fn().mockResolvedValue(registration)}});
  Object.defineProperty(navigator,"userAgent",{configurable:true,value:"Android Chrome"});
  permission=vi.fn().mockResolvedValue("granted");post=vi.fn().mockResolvedValue({enabled:true});
  vi.stubGlobal("isSecureContext",true);vi.stubGlobal("PushManager",function(){});
  vi.stubGlobal("Notification",{permission:"default",requestPermission:permission});
  vi.stubGlobal("matchMedia",()=>({matches:false}));
  vi.stubGlobal("MessageChannel",class {port1:any={onmessage:null,close:vi.fn()};port2={reply:(data:unknown)=>this.port1.onmessage({data})};});
  vi.stubGlobal("fetch",vi.fn(async (_url:string,init?:RequestInit)=>({ok:true,json:async()=>init?.body ? post(JSON.parse(String(init.body))) : {available:true,publicKey:key}})));
});
afterEach(()=>{cleanup();Reflect.deleteProperty(navigator,"serviceWorker");vi.unstubAllGlobals();vi.restoreAllMocks();});
test("permission is requested only after a deliberate tap, then server registration is required",async()=>{
  render(<CallNotifications/>);const button=await screen.findByRole("button",{name:"Enable call notifications"});
  expect(permission).not.toHaveBeenCalled();fireEvent.click(button);
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("Call notifications are enabled."));
  expect(permission).toHaveBeenCalledOnce();expect(post).toHaveBeenCalledWith(expect.objectContaining({action:"register"}));
});
test("denied permission does not create a subscription or claim enabled",async()=>{
  permission.mockResolvedValue("denied");render(<CallNotifications/>);fireEvent.click(await screen.findByRole("button",{name:"Enable call notifications"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("were not allowed"));expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
});
test("server failure is not reported as successful opt-in",async()=>{
  post.mockRejectedValue(new Error("Registration failed"));render(<CallNotifications/>);fireEvent.click(await screen.findByRole("button",{name:"Enable call notifications"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toBe("Registration failed"));
});
test("an installation-only active worker cannot enable call notifications",async()=>{
  workerVersion=0;render(<CallNotifications/>);fireEvent.click(await screen.findByRole("button",{name:"Enable call notifications"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("Close all LinkUp tabs"));expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
});
test("iPhone browser tab receives Home Screen guidance without a permission prompt",async()=>{
  Object.defineProperty(navigator,"userAgent",{configurable:true,value:"iPhone Safari"});render(<CallNotifications/>);
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("Home Screen first"));
  expect(screen.queryByRole("button",{name:"Enable call notifications"})).toBeNull();expect(permission).not.toHaveBeenCalled();
});
test("disable clears both browser and server subscriptions",async()=>{
  registration.pushManager.getSubscription.mockResolvedValue(subscription);render(<CallNotifications/>);
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("enabled for this device"));
  fireEvent.click(screen.getByRole("button",{name:"Disable on this device"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("disabled on this device"));
  expect(post).toHaveBeenCalledWith({action:"disable",endpoint:subscription.endpoint});expect(subscription.unsubscribe).toHaveBeenCalledOnce();
});
