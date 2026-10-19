import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createCalcomTestDb, calcomSqlTransport } from "./calcom-sql-fixture";
const orgA="10000000-0000-4000-8000-000000000001",orgB="10000000-0000-4000-8000-000000000002";
const clientId="20000000-0000-4000-8000-000000000001",meetingId="30000000-0000-4000-8000-000000000001";
let db:PGlite;
const state=vi.hoisted(()=>({rows:[] as Array<Record<string,unknown>>,clients:[] as Array<Record<string,unknown>>,updates:0,lookupError:false,writeError:false,race:false}));
vi.mock("@/lib/env",()=>({serverEnv:()=>({CALCOM_WEBHOOK_SECRET:"qa-secret",CALCOM_ORG_ID:orgA})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>calcomSqlTransport(db,()=>state.lookupError||state.writeError?{code:"XX000"}:state.race?{code:"40001"}:null)}));
import { POST } from "@/app/api/webhooks/calcom/route";
beforeAll(async()=>{db=await createCalcomTestDb();});
afterAll(async()=>{await db?.close();});

const times = { startTime: "2026-10-30T08:00:00Z", endTime: "2026-10-30T09:00:00Z" };
const moved = { uid: "new-uid", rescheduleUid: "old-uid", ...times };
const stamps = new Map<string,string>();
async function deliver(payload: Record<string, unknown>, triggerEvent = "BOOKING_RESCHEDULED", signed = true) {
  const key=JSON.stringify({triggerEvent,payload});
  if(!stamps.has(key)) stamps.set(key,new Date(Date.now()-60000+stamps.size*1000).toISOString());
  // Allow old tests to deliberately move their fixture into a foreign org or
  // pre-load the same UID/time. Booking writes themselves execute candidate SQL.
  const row=state.rows[0]!;
  await db.query("update meetings set org_id=$1,booking_uid=$2,starts_at=$3,ends_at=$4,status=$5 where id=$6",
    [row.org_id,row.booking_uid,row.starts_at,row.ends_at,row.status,row.id]);
  const raw=JSON.stringify({triggerEvent,payload,createdAt:stamps.get(key)});
  const response=await POST(new Request("http://localhost/api/webhooks/calcom",{method:"POST",body:raw,
    headers:signed?{"x-cal-signature-256":createHmac("sha256","qa-secret").update(raw).digest("hex")}: {}}));
  const result=await response.clone().json();
  if(result.outcome==="applied")state.updates++;
  state.rows=JSON.parse(JSON.stringify((await db.query("select * from meetings order by id")).rows));
  state.clients=JSON.parse(JSON.stringify((await db.query("select * from clients order by id")).rows));
  return response;
}
beforeEach(async () => {
  stamps.clear();
  await db.exec("truncate organizations,clients,meetings,notifications,booking_email_jobs,booking_email_provider_events cascade");
  await db.query("insert into organizations(id) values($1),($2)",[orgA,orgB]);
  Object.assign(state, { updates: 0, lookupError: false, writeError: false, race: false });
  state.rows = [{ id: meetingId, org_id: orgA, booking_uid: "old-uid", client_id: clientId,
    room_id: "same-room", starts_at: "2026-10-23T06:00:00Z", ends_at: "2026-10-23T07:00:00Z", status: "scheduled" }];
  state.clients = [{ id: clientId, org_id: orgA, company_name: "Old Company" }];
  await db.query("insert into clients(id,org_id,name,email,company_name) values($1,$2,'QA','qa@example.com','Old Company')",[clientId,orgA]);
  const row=state.rows[0]!;
  await db.query("insert into meetings(id,org_id,booking_uid,client_id,room_id,starts_at,ends_at,status,meeting_type,title) values($1,$2,$3,$4,$5,$6,$7,$8,'client','QA')",
    [row.id,row.org_id,row.booking_uid,row.client_id,row.room_id,row.starts_at,row.ends_at,row.status]);

});

test("Cal.com's changed uid updates the original meeting without inserting duplicates", async () => {
  expect((await deliver(moved)).status).toBe(200);
  expect(state.rows).toHaveLength(1);
  expect(Date.parse(String(state.rows[0]?.starts_at))).toBe(Date.parse(times.startTime));
  expect(Date.parse(String(state.rows[0]?.ends_at))).toBe(Date.parse(times.endTime));
  expect(state.rows[0]).toMatchObject({ id: meetingId, client_id: clientId, room_id: "same-room",
    booking_uid: "new-uid", status: "scheduled" });
});
test("identical replay succeeds without another write", async () => {
  await deliver(moved); expect((await deliver(moved)).status).toBe(200); expect(state.updates).toBe(1);
});
test("same-uid payloads still update the existing booking", async () => {
  expect((await deliver({ uid: "old-uid", ...times })).status).toBe(200);
  expect(Date.parse(String(state.rows[0]?.starts_at))).toBe(Date.parse(times.startTime));
});
test("another reschedule follows the new id, preserving the original meeting", async () => {
  await deliver(moved);
  expect((await deliver({ uid: "newer-uid", rescheduleUid: "new-uid", ...times, startTime: "2026-11-02T08:00:00Z", endTime: "2026-11-02T09:00:00Z" })).status).toBe(200);
  expect(state.rows[0]).toMatchObject({ id: meetingId, booking_uid: "newer-uid" });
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
  state.rows[0]!.org_id = orgB;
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

test("rescheduling synchronizes the linked CRM company without changing client or room identity", async () => {
  expect((await deliver({ ...moved, responses: { company: { label: "Company", value: "NEW TIME LLC" } } })).status).toBe(200);
  expect(state.clients[0]?.company_name).toBe("NEW TIME LLC");
  expect(state.rows[0]).toMatchObject({ client_id: clientId, room_id: "same-room" });
});
test("a company-only correction is not discarded as a duplicate time/UID", async () => {
  state.rows[0]!.booking_uid = "new-uid";
  state.rows[0]!.starts_at = times.startTime; state.rows[0]!.ends_at = times.endTime;
  expect((await deliver({ ...moved, responses: { company: "Corrected Company" } })).status).toBe(200);
  expect(state.clients[0]?.company_name).toBe("Corrected Company");
});
