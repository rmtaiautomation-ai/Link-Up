import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  secret: "qa-webhook-signing-secret" as string | undefined,
  orgId: undefined as string | undefined,
  orgs: [{ id: "org-a" }],
  adminCalls: 0,
}));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ CALCOM_WEBHOOK_SECRET: state.secret, CALCOM_ORG_ID: state.orgId }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => {
  state.adminCalls++;
  return { from: () => {
    const query = {
      select: () => query,
      eq: () => query,
      limit: async () => ({ data: state.orgs, error: null }),
      maybeSingle: async () => ({ data: state.orgs[0], error: null }),
      single: async () => ({ data: { id: "existing-qa-meeting" }, error: null }),
    };
    return query;
  } };
} }));
import { POST } from "@/app/api/webhooks/calcom/route";

function request(body: string, signature?: string) {
  return new Request("http://localhost/api/webhooks/calcom", {
    method: "POST", body,
    headers: signature ? { "x-cal-signature-256": signature } : {},
  });
}
function sign(body: string) {
  return createHmac("sha256", "qa-webhook-signing-secret").update(body).digest("hex");
}
beforeEach(() => {
  Object.assign(state, { secret: "qa-webhook-signing-secret", orgId: undefined, orgs: [{ id: "org-a" }], adminCalls: 0 });
});
describe("Module 12 Cal.com webhook boundary", () => {
  test("missing server secret fails closed even for PING", async () => {
    state.secret = undefined;
    expect((await POST(request('{"triggerEvent":"PING"}'))).status).toBe(503);
    expect(state.adminCalls).toBe(0);
  });
  test("unsigned requests are denied", async () => {
    expect((await POST(request('{"triggerEvent":"PING"}'))).status).toBe(401);
    expect(state.adminCalls).toBe(0);
  });
  test("incorrect signatures are denied", async () => {
    expect((await POST(request('{"triggerEvent":"PING"}', "invalid"))).status).toBe(401);
  });
  test("a correctly signed ping is accepted without database writes", async () => {
    const body = '{"triggerEvent":"PING"}';
    expect((await POST(request(body, sign(body)))).status).toBe(200);
    expect(state.adminCalls).toBe(0);
  });
  test.each(["null", "[]", '"text"', "{"])("signed invalid payload %s returns a useful 400", async (body) => {
    expect((await POST(request(body, sign(body)))).status).toBe(400);
  });
  test("multiple organizations cannot silently route a booking to the first organization", async () => {
    state.orgs = [{ id: "org-a" }, { id: "org-b" }];
    const body = JSON.stringify({ triggerEvent: "BOOKING_CREATED", payload: { uid: "qa-booking", attendees: [{ email: "qa@example.com" }] } });
    expect((await POST(request(body, sign(body)))).status).toBe(503);
  });
});
