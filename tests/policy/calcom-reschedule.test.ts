import { createHmac } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>, updates: 0,
  lookupError: false, writeError: false, race: false,
}));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ CALCOM_WEBHOOK_SECRET: "qa-secret", CALCOM_ORG_ID: "org-a" }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({
  from(table: string) {
    const filters: Record<string, unknown> = {};
    let values: Record<string, unknown> | undefined;
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters[key] = value; return query; },
      limit: async () => ({ data: [{ id: "org-a" }], error: null }),
      update: (value: Record<string, unknown>) => { values = value; return query; },
      single: async () => query.maybeSingle(),
      maybeSingle: async () => {
        if (table !== "meetings") throw new Error(`Unexpected table ${table}`);
        if ((!values && state.lookupError) || (values && state.writeError)) return { data: null, error: { code: "XX000" } };
        const row = state.rows.find(r => Object.entries(filters).every(([key, value]) => r[key] === value));
        if (values && state.race) return { data: null, error: null };
        if (row && values) { Object.assign(row, values); state.updates++; }
        return { data: row ? { ...row } : null, error: null };
      },
    };
    return query;
  },
}) }));
import { POST } from "@/app/api/webhooks/calcom/route";

const times = { startTime: "2026-10-30T08:00:00Z", endTime: "2026-10-30T09:00:00Z" };
const moved = { uid: "new-uid", rescheduleUid: "old-uid", ...times };
async function deliver(payload: Record<string, unknown>, triggerEvent = "BOOKING_RESCHEDULED", signed = true) {
  const body = JSON.stringify({ triggerEvent, payload });
  return POST(new Request("http://localhost/api/webhooks/calcom", {
    method: "POST", body,
    headers: signed ? { "x-cal-signature-256": createHmac("sha256", "qa-secret").update(body).digest("hex") } : {},
  }));
}
beforeEach(() => {
  Object.assign(state, { updates: 0, lookupError: false, writeError: false, race: false });
  state.rows = [{ id: "same-meeting", org_id: "org-a", booking_uid: "old-uid", client_id: "same-client",
    room_id: "same-room", starts_at: "2026-10-23T06:00:00Z", ends_at: "2026-10-23T07:00:00Z", status: "scheduled" }];
});

test("Cal.com's changed uid updates the original meeting without inserting duplicates", async () => {
  expect((await deliver(moved)).status).toBe(200);
  expect(state.rows).toHaveLength(1);
  expect(state.rows[0]).toMatchObject({ id: "same-meeting", client_id: "same-client", room_id: "same-room",
    booking_uid: "new-uid", starts_at: times.startTime, ends_at: times.endTime, status: "scheduled" });
});
test("identical replay succeeds without another write", async () => {
  await deliver(moved); expect((await deliver(moved)).status).toBe(200); expect(state.updates).toBe(1);
});
test("same-uid payloads still update the existing booking", async () => {
  expect((await deliver({ uid: "old-uid", ...times })).status).toBe(200);
  expect(state.rows[0]?.starts_at).toBe(times.startTime);
});
test("another reschedule follows the new id, preserving the original meeting", async () => {
  await deliver(moved);
  expect((await deliver({ uid: "newer-uid", rescheduleUid: "new-uid", ...times, startTime: "2026-11-02T08:00:00Z", endTime: "2026-11-02T09:00:00Z" })).status).toBe(200);
  expect(state.rows[0]).toMatchObject({ id: "same-meeting", booking_uid: "newer-uid" });
  expect((await deliver(moved)).status).toBe(404); // an obsolete delivery cannot revert the later reschedule
});
test("cancellation uses the updated booking id; a late reschedule replay cannot revive it", async () => {
  await deliver(moved);
  expect((await deliver({ uid: "new-uid" }, "BOOKING_CANCELLED")).status).toBe(200);
  expect(state.rows[0]?.status).toBe("cancelled");
  expect((await deliver(moved)).status).toBe(200);
  expect(state.rows[0]?.status).toBe("cancelled");
  expect(state.updates).toBe(2);
});
test.each(["BOOKING_CANCELLED", "BOOKING_RESCHEDULED"])("%s never acknowledges a nonexistent or foreign booking", async event => {
  state.rows[0]!.org_id = "org-b";
  expect((await deliver(moved, event)).status).toBe(404);
  expect(state.updates).toBe(0);
});
test.each([
  { startTime: "invalid" }, { endTime: "invalid" }, { endTime: "2026-10-29T08:00:00Z" },
  { startTime: null }, { endTime: undefined }, { rescheduleUid: 123 }, { uid: " " },
])("invalid reschedule data is rejected without writes: %j", async invalid => {
  expect((await deliver({ ...moved, ...invalid })).status).toBe(400); expect(state.updates).toBe(0);
});
test("database lookup failures are not reported as missing bookings", async () => {
  state.lookupError = true;
  expect((await deliver(moved)).status).toBe(500); expect(state.updates).toBe(0);
});
test("database write failures are not reported as success", async () => {
  state.writeError = true;
  expect((await deliver(moved)).status).toBe(500); expect(state.updates).toBe(0);
});
test("concurrent changes that affect zero rows request a retry", async () => {
  state.race = true;
  expect((await deliver(moved)).status).toBe(409); expect(state.updates).toBe(0);
});
test("unsigned requests cannot reschedule meetings", async () => {
  expect((await deliver(moved, "BOOKING_RESCHEDULED", false)).status).toBe(401); expect(state.updates).toBe(0);
});
