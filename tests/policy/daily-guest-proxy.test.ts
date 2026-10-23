import { beforeEach,expect,test,vi } from "vitest";
import { NextRequest,NextResponse } from "next/server";
const state=vi.hoisted(()=>({signedIn:false}));
vi.mock("@/lib/supabase/proxy",()=>({updateSession:async()=>({response:NextResponse.next(),user:state.signedIn?{id:"member"}:null})}));
import { proxy } from "@/proxy";
beforeEach(()=>{state.signedIn=false;});
test("a guest capability POST reaches the endpoint without a Supabase sign-in redirect",async()=>{
  const r=await proxy(new NextRequest("https://robots.example/api/guest/meetings/controlled-booking/conference",{method:"POST"}));
  expect(r.status).toBe(200);expect(r.headers.get("location")).toBeNull();
});
test.each(["/api/guest/meetings/short/conference","/api/guest/meetings/controlled-booking/conference/other","/api/guest/other","/api/meetings/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa/conference","/settings"])("unrelated or malformed path %s retains its session boundary",async path=>{
  const r=await proxy(new NextRequest(`https://robots.example${path}`,{method:"POST"}));
  expect(r.status).toBe(307);expect(new URL(r.headers.get("location")!).pathname).toBe("/login");
});
test("the guest exception does not expose a GET conference route",async()=>{
  expect((await proxy(new NextRequest("https://robots.example/api/guest/meetings/controlled-booking/conference"))).status).toBe(307);
});
test("only the exact worker POST bypasses cookie login; the handler still requires its bearer",async()=>{
  expect((await proxy(new NextRequest("https://robots.example/api/cron/daily-lifecycle",{method:"POST"}))).status).toBe(200);
  for(const [method,path] of [["GET","/api/cron/daily-lifecycle"],["POST","/api/cron/daily-lifecycle/other"],["POST","/api/cron/other"]]){
    expect((await proxy(new NextRequest(`https://robots.example${path}`,{method}))).status).toBe(307);
  }
});
