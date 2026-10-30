import {afterEach,beforeEach,expect,test,vi} from "vitest";
import {NextRequest,NextResponse} from "next/server";
const admin=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/supabase/proxy",()=>({updateSession:async()=>({response:NextResponse.next(),user:null})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:admin}));
import {proxy} from "@/proxy";
import {POST as enrich} from "@/app/api/cron/baserow-enrichment/route";
import {POST as profile} from "@/app/api/cron/baserow-profiles/route";
const secret="local-worker-proxy-fixture-".repeat(2);
const routes=["/api/cron/baserow-enrichment","/api/cron/baserow-profiles"];
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv("BASEROW_CRON_SECRET",secret);vi.stubEnv("BASEROW_WORKER_ENABLED","false");vi.stubEnv("BASEROW_PROFILES_ENABLED","false");});
afterEach(()=>vi.unstubAllEnvs());
test.each(routes)("exact cookie-free POST %s reaches its protected handler",async path=>{
  const response=await proxy(new NextRequest("https://robots.example"+path,{method:"POST"}));expect(response.status).toBe(200);expect(response.headers.get("location")).toBeNull();
});
test.each(routes.flatMap(path=>[["GET",path],["PUT",path],["POST",path+"/other"]]))("%s %s retains the session boundary",async(method,path)=>{
  const response=await proxy(new NextRequest("https://robots.example"+path,{method}));expect(response.status).toBe(307);expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
});
test.each([[routes[0]!,enrich],[routes[1]!,profile]] as const)("proxy handoff to %s still requires bearer authentication",async(path,handler)=>{
  const missing=new NextRequest("https://robots.example"+path,{method:"POST"});expect((await proxy(missing)).status).toBe(200);expect((await handler(missing)).status).toBe(401);
  const valid=new NextRequest("https://robots.example"+path,{method:"POST",headers:{authorization:`Bearer ${secret}`}});expect((await proxy(valid)).status).toBe(200);
  const response=await handler(valid);expect(response.status).toBe(200);expect(await response.json()).toEqual({status:"disabled"});expect(admin).not.toHaveBeenCalled();
});
