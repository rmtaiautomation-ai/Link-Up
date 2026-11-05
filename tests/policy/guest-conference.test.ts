import { beforeEach, afterEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ read: vi.fn(), sign: vi.fn(), daily: false }));
vi.mock("@/lib/daily/selection", () => ({ dailyClientMeetingSelected: async () => state.daily }));
vi.mock("@/lib/meetings/guest", async (original) => ({ ...await original<object>(), readGuestBooking: state.read }));
vi.mock("@/lib/meetings/jaas-jwt", () => ({ generateJaasJwt: state.sign }));
// Selection and booking reads are mocked in this local unit suite. Do not
// require real backend credentials merely to construct the unused dependency.
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
import { getGuestConferenceAccess } from "@/lib/meetings/guest-conference";
import { guestMeetingView, type GuestBookingRow } from "@/lib/meetings/guest";
const row: GuestBookingRow = { id: "qa-meeting", org_id: "qa-org", client_id: "qa-client", booking_uid: "qa-booking",
  status: "in_progress", room_id: "same-host-room", title: "QA", team_id: null,
  starts_at: "2026-10-19T05:00:00Z", ends_at: "2026-10-19T06:00:00Z", ended_at: null, timezone: "UTC", client: { name: "QA", email: "qa@example.com" } };
beforeEach(() => { row.last_activity_at = new Date(Date.now()-30_000).toISOString(); vi.stubEnv("NEXT_PUBLIC_JAAS_APP_ID", "qa-app"); state.read.mockReset().mockResolvedValue(row); state.sign.mockReset().mockReturnValue("signed-guest-token"); });
afterEach(() => { state.daily = false; vi.unstubAllEnvs(); });

test("selected Daily guest view returns only an authorized endpoint and never mints JaaS credentials", async () => {
  state.daily = true;
  expect(await getGuestConferenceAccess("qa-booking")).toEqual({ ok: true, roomId: row.room_id, jwt: null, displayName: "QA",
    dailyEndpoint: "/api/guest/meetings/qa-booking/conference" });
  expect(state.sign).not.toHaveBeenCalled();
});
test.each(["waiting", "cancelled"])("Daily selection cannot bypass %s guest access", async status => {
  state.daily = true; state.read.mockResolvedValue({ ...row, status });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false); expect(state.sign).not.toHaveBeenCalled();
});
test("cancellation racing the Daily page guard prevents the endpoint being returned", async () => {
  state.daily = true; state.read.mockResolvedValueOnce(row).mockResolvedValueOnce({ ...row, status: "cancelled" });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false); expect(state.sign).not.toHaveBeenCalled();
});

test.each(["scheduled", "waiting", "ended", "cancelled", "missed", "declined"])("%s guests cannot obtain conference credentials", async (status) => {
  state.read.mockResolvedValue({ ...row, status });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
  expect(state.sign).not.toHaveBeenCalled();
});
test("an expired waiting appointment cannot obtain a token", async () => {
  state.read.mockResolvedValue({ ...row, status: "waiting", ends_at: "2020-01-01T00:00:00Z" });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
  expect(state.sign).not.toHaveBeenCalled();
});
test("an admitted guest receives the host's exact room and restricted identity", async () => {
  const access = await getGuestConferenceAccess("qa-booking");
  expect(access).toEqual({ ok: true, roomId: "same-host-room", jwt: "signed-guest-token", displayName: "QA" });
  expect(state.sign).toHaveBeenCalledWith(expect.objectContaining({ roomId: "same-host-room", ttlSeconds: 600,
    user: expect.objectContaining({ isModerator: false, isGuest: true, email: "" }) }));
});
test("missing JaaS signing configuration cannot switch the guest to another provider", async () => {
  state.sign.mockReturnValue(null);
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
});
test("an end racing token issuance prevents credentials being returned", async () => {
  state.read.mockResolvedValueOnce(row).mockResolvedValueOnce({ ...row, status: "ended", ended_at: new Date().toISOString() });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
});
test("waiting page DTOs exclude room and organization identifiers and guest credentials", () => {
  const view = guestMeetingView({ ...row, status: "waiting" });
  expect(Object.keys(view).sort()).toEqual(["clientName", "startsAt", "status", "timezone", "title"]);
});
test("unknown links and lookup failures cannot yield a token", async () => {
  state.read.mockResolvedValueOnce(null);
  expect((await getGuestConferenceAccess("bad-booking")).ok).toBe(false);
  state.read.mockRejectedValueOnce(new Error("backend unavailable"));
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
  expect(state.sign).not.toHaveBeenCalled();
});

test("refreshing an admitted room checks admission again and issues fresh restricted access", async () => {
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(true);
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(true);
  expect(state.read.mock.calls).toEqual(Array.from({ length: 4 }, () => ["qa-booking"]));
  const identities = state.sign.mock.calls.map(([args]) => args.user);
  expect(identities[0].id).not.toBe(identities[1].id);
  expect(identities.every((identity) => identity.isGuest && !identity.isModerator)).toBe(true);
});

test.each(["ended", "cancelled"])("refresh after %s cannot reuse earlier successful room access", async (status) => {
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(true);
  state.sign.mockClear();
  state.read.mockResolvedValue({ ...row, status });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
  expect(state.sign).not.toHaveBeenCalled();
});

test("cancellation during the room guard prevents the signed token being returned", async () => {
  state.read.mockResolvedValueOnce(row).mockResolvedValueOnce({ ...row, status: "cancelled" });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
});


test("an abandoned admitted booking cannot mint new room credentials after expiry", async () => {
  state.read.mockResolvedValue({ ...row, ends_at: new Date(Date.now()-3600000).toISOString(), last_activity_at: null });
  expect((await getGuestConferenceAccess("qa-booking")).ok).toBe(false);
  expect(state.sign).not.toHaveBeenCalled();
});
