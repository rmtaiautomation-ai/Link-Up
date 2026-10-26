import { beforeEach, afterEach, expect, test, vi } from "vitest";
import { guestBookingStatus } from "@/lib/meetings/guest-state";
import { DailyError } from "@/lib/daily/api";

const org = "a0000000-0000-4000-8000-000000000001", foreign = "a0000000-0000-4000-8000-000000000002";
const meetingId = "c0000000-0000-4000-8000-000000000001", userId = "b0000000-0000-4000-8000-000000000001";
const state = vi.hoisted(() => ({ accessKind: "allowed", member: true, team: true, signal: true,
  meeting: null as Record<string, any> | null, guest: null as Record<string, any> | null, readsFail: false,
  role: "team_member", cachedRole: "team_member", assigned: false }));
const ensure = vi.hoisted(() => vi.fn());
const issue = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: state.accessKind,
  viewer: { userId, email: "test@example.com", fullName: "QA" }, membership: { orgId: org, role: state.cachedRole } }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: (table: string) => {
  const q = { select: () => q, eq: () => q, is: () => q, or: () => q, maybeSingle: async () => ({ error: state.readsFail ? {} : null,
    data: table === "org_members" ? state.member ? { user_id: userId, role: state.role } : null : table === "meetings" ? state.meeting :
      table === "team_members" ? state.team ? { id: "membership" } : null : table === "call_signals" ? state.signal ? {
        id: "signal", meeting_id: meetingId, caller_id: userId, callee_id: "b0000000-0000-4000-8000-000000000002",
      } : null : table === "daily_meeting_rooms" && state.assigned ? {meeting_id:meetingId,org_id:org} : null }) , limit: () => q };
  return q;
} }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({from:()=>{
  const q={select:()=>q,eq:()=>q,limit:()=>q,maybeSingle:async()=>({data:state.assigned?{meeting_id:meetingId,org_id:org}:null,error:state.readsFail?{}:null})};return q;
}}) }));
vi.mock("@/lib/meetings/guest", () => ({ readGuestBooking: async (uid: string) => uid === "controlled-booking" ? state.guest : null,
  guestMeetingView: (row: Record<string, any>) => ({ status: guestBookingStatus(row as any), clientName: "Guest" }) }));
vi.mock("@/lib/daily/rooms", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/daily/rooms")>(), ensureDailyRoom: ensure }));
vi.mock("@/lib/daily/tokens", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/daily/tokens")>(), issueDailyJoin: issue }));
import { POST as memberPost } from "@/app/api/meetings/[meetingId]/conference/route";
import { POST as guestPost } from "@/app/api/guest/meetings/[bookingUid]/conference/route";

const memberContext = { params: Promise.resolve({ meetingId }) };
const guestContext = { params: Promise.resolve({ bookingUid: "controlled-booking" }) };
function request(body?: string, origin?: string) {
  return new Request("https://robots.example/api/conference", { method: "POST", body,
    headers: origin ? { origin } : {} });
}
test("an explicitly configured HTTPS proxy origin is accepted while foreign and internal browser origins are denied", async () => {
  vi.stubEnv("DAILY_CONFERENCE_PUBLIC_ORIGIN", "https://qa-proxy.example");
  expect((await memberPost(request("{}", "https://qa-proxy.example"), memberContext)).status).toBe(202);
  ensure.mockClear();
  for (const origin of ["https://foreign.example", "https://robots.example"]) {
    expect((await memberPost(request("{}", origin), memberContext)).status).toBe(403);
  }
  expect(ensure).not.toHaveBeenCalled();
});
test.each(["http://qa.example", "https://qa.example/path", "https://qa.example/", "https://user:pass@qa.example"])("invalid proxy origin %s fails closed", async origin => {
  vi.stubEnv("DAILY_CONFERENCE_PUBLIC_ORIGIN", origin);
  expect((await memberPost(request("{}", origin), memberContext)).status).toBe(503);
  expect(ensure).not.toHaveBeenCalled();
});
beforeEach(() => {
  state.accessKind = "allowed"; state.member = true; state.team = true; state.signal = true; state.readsFail = false;
  state.role = "team_member"; state.cachedRole = "team_member";
  state.assigned = false;
  vi.stubEnv("DAILY_QA_CALL_USER_IDS", "");
  state.meeting = { id: meetingId, org_id: org, meeting_type: "team_meeting", team_id: "team", host_id: "someone-else",
    status: "active", starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3_600_000).toISOString(),
    created_at: new Date().toISOString(), ended_at: null, last_activity_at: null };
  state.guest = { ...state.meeting, meeting_type: "client", status: "in_progress", booking_uid: "controlled-booking" };
  vi.stubEnv("DAILY_BACKEND_ORG_ID", org); vi.stubEnv("DAILY_BACKEND_MEETING_IDS", meetingId);
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED", "false"); issue.mockReset();
  ensure.mockReset().mockResolvedValue({ room_name: "rh-daily-test-1", room_url: "https://qa.daily.co/rh-daily-test-1",
    provider_room_id: "d0000000-0000-4000-8000-000000000001", lease_id: "must-not-leak", org_id: org });
});

test.each(["member", "guest"])("selected %s receives a non-cached credential only with Phase 3 enabled", async kind => {
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED", "true");
  issue.mockResolvedValue({ provider: "daily", joinReady: true, token: "memory-only-test-credential", expiresAt: "soon", roomUrl: "https://qa.daily.co/room" });
  const response = kind === "member" ? await memberPost(request(), memberContext) : await guestPost(request(), guestContext);
  expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect((await response.json()).token).toBe("memory-only-test-credential");
  expect(ensure).not.toHaveBeenCalled(); expect(issue).toHaveBeenCalledTimes(1);
  const callback = issue.mock.calls[0]![4];
  if (kind === "member") state.member = false; else state.guest!.status = "cancelled";
  await expect(callback()).rejects.toBeInstanceOf(Error);
});

test.each(["member","guest"])("normal assigned client %s gets Daily without an exact test ID",async kind=>{
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  state.assigned=true;state.meeting!.meeting_type="client";state.meeting!.status="in_progress";
  issue.mockResolvedValue({provider:"daily",joinReady:true,token:"private-credential"});
  const response=kind==="member"?await memberPost(request(),memberContext):await guestPost(request(),guestContext);
  expect(response.status).toBe(200);expect(issue).toHaveBeenCalledOnce();
});

test("normal guest cannot join an unassigned legacy client via the Daily endpoint",async()=>{
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS","");vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED","true");
  expect((await guestPost(request(),guestContext)).status).toBe(404);expect(issue).not.toHaveBeenCalled();
});

test("a demoted administrator cannot retain cached client access when issuing credentials", async () => {
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED", "true"); state.cachedRole = "administrator";
  state.meeting!.meeting_type = "client"; state.meeting!.team_id = null;
  expect((await memberPost(request(), memberContext)).status).toBe(404); expect(issue).not.toHaveBeenCalled();
});
afterEach(() => vi.unstubAllEnvs());

test.each(["instant", "call", "team_meeting", "client"])("authorized %s meeting returns only room preparation details", async type => {
  state.meeting!.meeting_type = type;
  const response = await memberPost(request(), memberContext);
  expect(response.status).toBe(202); expect(response.headers.get("cache-control")).toBe("private, no-store");
  const body = await response.json();
  expect(body).toEqual({ provider: "daily", status: "ready", joinReady: false,
    roomId: "d0000000-0000-4000-8000-000000000001", roomName: "rh-daily-test-1", roomUrl: "https://qa.daily.co/rh-daily-test-1" });
  expect(JSON.stringify(body)).not.toContain("must-not-leak");
  expect(ensure).toHaveBeenCalledTimes(1);
});

test.each(["signed-out", "no-membership", "account-disabled", "pending-invitation"])("%s cannot provision a room", async kind => {
  state.accessKind = kind;
  const response = await memberPost(request(), memberContext);
  expect(response.status).toBe(kind === "signed-out" ? 401 : 403); expect(ensure).not.toHaveBeenCalled();
});

test("invalid ID and cross-origin requests fail before provisioning", async () => {
  expect((await memberPost(request(), { params: Promise.resolve({ meetingId: "bad" }) })).status).toBe(400);
  expect((await memberPost(request(undefined, "https://foreign.example"), memberContext)).status).toBe(403);
  expect(ensure).not.toHaveBeenCalled();
});

test.each(['{"roomName":"arbitrary"}', '{"permissions":{"canSend":true}}', '{"generation":2}', '{"role":"owner"}', '[]', '{'])("untrusted body %s is rejected", async body => {
  expect((await memberPost(request(body), memberContext)).status).toBe(400); expect(ensure).not.toHaveBeenCalled();
});

test("oversized body is rejected without provider calls", async () => {
  expect((await memberPost(request("x".repeat(1025)), memberContext)).status).toBe(413); expect(ensure).not.toHaveBeenCalled();
});

test("a same-origin empty JSON request is accepted", async () => {
  expect((await memberPost(request("{}", "https://robots.example"), memberContext)).status).toBe(202);
});

test("non-team member and non-call participant are denied", async () => {
  state.team = false;
  expect((await memberPost(request(), memberContext)).status).toBe(404);
  state.meeting!.meeting_type = "call"; state.signal = false;
  expect((await memberPost(request(), memberContext)).status).toBe(404); expect(ensure).not.toHaveBeenCalled();
});

test("foreign org, removed member, missing meeting and database errors fail closed", async () => {
  state.meeting!.org_id = foreign;
  expect((await memberPost(request(), memberContext)).status).toBe(404);
  state.member = false;
  expect((await memberPost(request(), memberContext)).status).toBe(403);
  state.member = true; state.meeting = null;
  expect((await memberPost(request(), memberContext)).status).toBe(404);
  state.readsFail = true;
  expect((await memberPost(request(), memberContext)).status).toBe(403);
  expect(ensure).not.toHaveBeenCalled();
});

test.each(["ended", "cancelled", "declined", "missed", "pending"])("%s meetings are not provisioned", async status => {
  state.meeting!.status = status;
  expect((await memberPost(request(), memberContext)).status).toBe(410); expect(ensure).not.toHaveBeenCalled();
});

test("elapsed meeting and unanswered callee are blocked", async () => {
  state.meeting!.ends_at = new Date(Date.now() - 1000).toISOString();
  expect((await memberPost(request(), memberContext)).status).toBe(410);
  state.meeting!.ends_at = new Date(Date.now() + 100000).toISOString();
  state.meeting!.meeting_type = "call"; state.meeting!.status = "ringing";
  expect((await memberPost(request(), memberContext)).status).toBe(409); expect(ensure).not.toHaveBeenCalled();
});

test("unselected meetings stay on their existing integration", async () => {
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS", "");
  expect((await memberPost(request(), memberContext)).status).toBe(404); expect(ensure).not.toHaveBeenCalled();
});
test("selected caller pair obtains fresh Daily credentials for a newly created call UUID", async () => {
  vi.stubEnv("DAILY_BACKEND_MEETING_IDS", "");
  vi.stubEnv("DAILY_QA_CALL_USER_IDS", `${userId},b0000000-0000-4000-8000-000000000002`);
  vi.stubEnv("DAILY_CONFERENCE_TOKENS_ENABLED", "true");state.meeting!.meeting_type="call";state.meeting!.host_id=userId;
  issue.mockResolvedValue({provider:"daily",joinReady:true,token:"memory-only-test-credential"});
  expect((await memberPost(request(),memberContext)).status).toBe(200);expect(issue).toHaveBeenCalledTimes(1);
  state.member=false;await expect(issue.mock.calls[0]![4]()).rejects.toBeInstanceOf(Error);
});

test("membership removal during provisioning withholds room details", async () => {
  ensure.mockImplementationOnce(async () => { state.member = false; return { room_url: "must-not-disclose" }; });
  const response = await memberPost(request(), memberContext);
  expect(response.status).toBe(403); expect(await response.text()).not.toContain("must-not-disclose");
});

test.each([["backoff", 429], ["busy", 409], ["conflict", 409], ["unavailable", 410], ["provider_auth", 503], ["provider_rate_limit", 503], ["database", 503]] as const)("%s returns a safe %s response", async (code, status) => {
  ensure.mockRejectedValueOnce(new DailyError(code));
  expect((await memberPost(request(), memberContext)).status).toBe(status);
});

test("an admitted selected guest gets no privileged fields or token", async () => {
  const response = await guestPost(request(), guestContext);
  expect(response.status).toBe(202);
  const body = await response.json(); expect(body.joinReady).toBe(false);
  expect(body.token).toBeUndefined(); expect(body.lease_id).toBeUndefined(); expect(body.org_id).toBeUndefined();
});

test.each(["scheduled", "waiting", "cancelled", "ended"])("guest in %s state cannot provision a room", async status => {
  state.guest!.status = status;
  expect((await guestPost(request(), guestContext)).status).toBe(404); expect(ensure).not.toHaveBeenCalled();
});

test("unknown/foreign/unselected guest capability never invokes provider provisioning", async () => {
  expect((await guestPost(request(), { params: Promise.resolve({ bookingUid: "wrong" }) })).status).toBe(404);
  state.guest!.org_id = foreign;
  expect((await guestPost(request(), guestContext)).status).toBe(404); expect(ensure).not.toHaveBeenCalled();
});

test("guest cancellation racing the provider operation withholds room details", async () => {
  ensure.mockImplementationOnce(async () => { state.guest!.status = "cancelled"; return { room_url: "must-not-disclose" }; });
  const response = await guestPost(request(), guestContext);
  expect(response.status).toBe(404); expect(await response.text()).not.toContain("must-not-disclose");
});
