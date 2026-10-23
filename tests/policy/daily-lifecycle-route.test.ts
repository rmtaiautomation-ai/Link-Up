import { afterEach, beforeEach, expect, test, vi } from "vitest";
const worker=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({})}));
vi.mock("@/lib/daily/lifecycle",()=>({runDailyLifecycleWorker:worker}));
import { POST } from "@/app/api/cron/daily-lifecycle/route";
const secret="phase6-test-only-secret-32-characters";
beforeEach(()=>{vi.stubEnv("DAILY_LIFECYCLE_CRON_SECRET",secret);worker.mockReset().mockResolvedValue({checked:1,retired:1,pending:0});});
afterEach(()=>vi.unstubAllEnvs());
const request=(value?:string)=>new Request("https://app.example/api/cron/daily-lifecycle",{method:"POST",headers:value?{authorization:`Bearer ${value}`}:{}});
test.each([undefined,"wrong"])("worker rejects missing/wrong bearer before storage (%s)",async value=>{
  expect((await POST(request(value))).status).toBe(401);expect(worker).not.toHaveBeenCalled();
});
test("unconfigured/short secret fails closed",async()=>{vi.stubEnv("DAILY_LIFECYCLE_CRON_SECRET","short");expect((await POST(request("short"))).status).toBe(401);});
test("authorized bounded cleanup returns counts without caching",async()=>{
  const response=await POST(request(secret));expect(response.status).toBe(200);expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({checked:1,retired:1,pending:0});
});
test("storage/configuration failure is sanitized and retryable",async()=>{
  worker.mockRejectedValue(new Error("private provider response"));const response=await POST(request(secret));
  expect(response.status).toBe(503);expect(await response.text()).not.toContain("private provider");
});
