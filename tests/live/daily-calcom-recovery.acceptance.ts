import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { POST } from "@/app/api/webhooks/calcom/route";
import { admin } from "../policy/fixtures";

// One local recovery delivery of the captured actual vendor bytes. This is
// deliberately NOT labeled an automatic vendor retry. The resident receiver
// owns exact provider cleanup; do not run this without that active QA session.
test("captured vendor delivery recovers the exact existing live QA booking without another appointment", async () => {
  if (process.env.DAILY_VENDOR_RECOVERY !== "1") throw new Error("Explicit DAILY_VENDOR_RECOVERY=1 required.");
  const dir = "test-results/daily-calcom-vendor";
  const c = JSON.parse(readFileSync(`${dir}/config.json`, "utf8"));
  const captured = JSON.parse(readFileSync(`${dir}/booking-created.json`, "utf8"));
  const vendor = JSON.parse(readFileSync(`${dir}/booking-created-api.json`, "utf8")).response.data;
  const fixture = JSON.parse(readFileSync(`${dir}/existing-qa-fixture.json`, "utf8"));
  const event = JSON.parse(captured.raw);
  if (!c.useExistingQaBooking || c.orgId !== process.env.CALCOM_ORG_ID || vendor.uid !== c.selectedUid ||
    vendor.metadata?.qaRun !== c.runId || event.triggerEvent !== "BOOKING_CREATED" || event.payload?.uid !== c.selectedUid ||
    event.payload?.attendees?.[0]?.email !== c.email || !c.email.includes(`+daily-phase4-${c.runId}@`)) {
    throw new Error("Exact QA identity proof required before recovery.");
  }
  const m = await admin.from("meetings").select("id,client_id,room_id,status").eq("org_id", c.orgId).eq("booking_uid", c.selectedUid).single();
  expect(m.error?.code).toBeUndefined(); expect(m.data?.id).toBe(fixture.meetingId); expect(m.data?.status).toBe("scheduled");
  vi.stubEnv("CALCOM_WEBHOOK_SECRET", c.secret);
  vi.stubEnv("DAILY_BOOKING_POC_ORG_ID", c.orgId); vi.stubEnv("DAILY_BOOKING_POC_UID", c.selectedUid);
  try {
    const r = await POST(new Request("http://127.0.0.1/api/webhooks/calcom", { method: "POST", body: captured.raw,
      headers: { "x-cal-signature-256": captured.signature } }));
    expect(r.status).toBe(200);
    const result = await r.json(); expect(result.meetingId).toBe(fixture.meetingId); expect(result.dailyRoom?.status).toBe("ready");
    const current = await admin.from("meetings").select("id,client_id,room_id").eq("org_id", c.orgId).eq("booking_uid", c.selectedUid);
    expect(current.data).toHaveLength(1); expect(current.data?.[0]).toEqual({ id: fixture.meetingId, client_id: fixture.clientId, room_id: fixture.legacyRoomId });
    const clients = await admin.from("clients").select("id").eq("org_id", c.orgId).eq("email", c.email);
    expect(clients.data).toHaveLength(1); expect(clients.data?.[0]?.id).toBe(fixture.clientId);
    writeFileSync("output/daily-migration/phase4/local-recovery-results.json", JSON.stringify({
      scope: "local_replay_of_actual_vendor_signed_bytes_actual_hosted_booking_real_daily_api",
      automaticVendorRetry: false, passed: true, http: r.status, meetingIdentityPreserved: true,
      clientIdentityPreserved: true, legacyRoomIdentityPreserved: true, additionalAppointmentsCreated: 0,
      rawSha256: createHash("sha256").update(captured.raw).digest("hex"), finishedAt: new Date().toISOString(),
    }, null, 2) + "\n");
  } finally { vi.unstubAllEnvs(); }
});
