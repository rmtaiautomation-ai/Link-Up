import { afterEach, beforeEach, expect, test, vi } from "vitest";
const mocks=vi.hoisted(()=>({admin:vi.fn(()=>({})),config:vi.fn(()=>({orgId:"org"})),worker:vi.fn(async()=>({status:"idle",claimed:0}))}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:mocks.admin}));
vi.mock("@/lib/baserow/client",()=>({baserowConfigFromEnvironment:mocks.config}));
vi.mock("@/lib/baserow/worker",()=>({runBaserowWorker:mocks.worker}));
import { POST } from "@/app/api/cron/baserow-enrichment/route";
const secret="local-cron-fixture-".repeat(3);
const request=(authorization:string|null=`Bearer ${secret}`)=>new Request("http://localhost/api/cron/baserow-enrichment",{method:"POST",headers:authorization?{authorization}:{}});
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv("BASEROW_CRON_SECRET",secret);vi.stubEnv("BASEROW_WORKER_ENABLED","true");});
afterEach(()=>vi.unstubAllEnvs());
test.each([null,"Bearer incorrect","bearer incorrect","",`Bearer ${secret}extra`])("unauthorized request is denied before any DB/provider work (%s)",async authorization=>{
  const response=await POST(request(authorization));expect(response.status).toBe(401);expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(mocks.admin).not.toHaveBeenCalled();expect(mocks.worker).not.toHaveBeenCalled();
});
test("missing/short configured secret fails closed",async()=>{
  for(const value of ["","short"]){vi.stubEnv("BASEROW_CRON_SECRET",value);expect((await POST(request())).status).toBe(401);}
});
test("disabled worker does not inspect runtime credentials or create a DB client",async()=>{
  vi.stubEnv("BASEROW_WORKER_ENABLED","false");const response=await POST(request());expect(await response.json()).toEqual({status:"disabled"});
  expect(mocks.config).not.toHaveBeenCalled();expect(mocks.admin).not.toHaveBeenCalled();
});
test("authorized enabled worker returns bounded aggregate status",async()=>{
  const response=await POST(request());expect(response.status).toBe(200);expect(await response.json()).toEqual({status:"idle",claimed:0});expect(mocks.worker).toHaveBeenCalledTimes(1);
});
test("configuration/storage failures are sanitized, with no credential/body details",async()=>{
  mocks.worker.mockRejectedValueOnce(new Error("private provider payload fixture"));const response=await POST(request());expect(response.status).toBe(503);
  expect(JSON.stringify(await response.json())).not.toContain("private provider");
});
