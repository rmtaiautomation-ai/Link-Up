import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runBookingEmailWorker } from "../../lib/booking-email/worker";
import { EmailSendError } from "../../lib/booking-email/resend";
import type { BookingEmailConfig } from "../../lib/booking-email/config";

let db: PGlite;
const org = "10000000-0000-4000-8000-000000000001";
const foreign = "10000000-0000-4000-8000-000000000002";
const primary = "20000000-0000-4000-8000-000000000001";
const administrator = "20000000-0000-4000-8000-000000000002";
const member = "20000000-0000-4000-8000-000000000003";
const client = "30000000-0000-4000-8000-000000000001";
type Row = Record<string, any>;
async function rows(sql: string, values: unknown[] = []) { return (await db.query<Row>(sql, values)).rows; }
// Exercise the real worker against the actual PostgreSQL functions. Only replace
// the PostgREST transport and outbound mail, not job/trigger/database behavior.
function store() {
  const normalize = (data: unknown) => JSON.parse(JSON.stringify(data));
  return {
    rpc: async (name: string, args: Record<string, unknown>) => {
      try {
        const params = Object.keys(args).map((key, i) => `${key}=>$${i + 1}`).join(",");
        if (name === "claim_booking_email_jobs") return { data: normalize(await rows(`select * from ${name}(${params})`, Object.values(args))), error: null };
        const result = await rows(`select ${name}(${params}) as result`, Object.values(args));
        return { data: normalize(result[0]!.result), error: null };
      } catch (error) { return { data: null, error }; }
    },
    from: (table: string) => {
      let columns = "*"; const filters: Record<string, unknown> = {};
      const query = { select: (value: string) => { columns = value; return query; },
        eq: (key: string, value: unknown) => { filters[key] = value; return query; },
        maybeSingle: async () => {
          const where = Object.keys(filters).map((key, i) => `${key}=$${i + 1}`).join(" and ");
          const result = await rows(`select ${columns} from ${table} where ${where}`, Object.values(filters));
          return { data: result[0] ? normalize(result[0]) : null, error: null };
        } };
      return query;
    },
  } as unknown as SupabaseClient;
}
const config: BookingEmailConfig = { mode: "test", apiKey: "test-key", from: "bookings@example.com", siteUrl: "https://app.example.com",
  startAt: "2020-01-01T00:00:00Z", testTo: "test-recipient@example.com", orgId: org };
async function meeting(hours = 48) {
  return (await rows(`insert into meetings(org_id,client_id,booking_uid,meeting_type,status,title,starts_at,ends_at,timezone)
    values($1,$2,gen_random_uuid()::text,'client','scheduled','QA appointment',now()+($3||' hours')::interval,
    now()+(($3::int+1)||' hours')::interval,'Asia/Manila') returning *`, [org, client, hours]))[0]!;
}
async function asUser(userId: string, sql: string) {
  await db.exec("begin; set local role authenticated;");
  try { await db.query("select set_config('request.jwt.claim.sub',$1,true)", [userId]); return await rows(sql); }
  finally { await db.exec("rollback;"); }
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
    create type notification_kind as enum ('client_booking','message','team_message','meeting_soon');
    create table organizations(id uuid primary key);
    create table org_members(org_id uuid,user_id uuid,role text,status text,removed_at timestamptz);
    create table clients(id uuid primary key,org_id uuid,name text,email text);
    create table meetings(id uuid primary key default gen_random_uuid(),org_id uuid references organizations(id),
      client_id uuid,booking_uid text unique,meeting_type text,status text,title text,starts_at timestamptz,
      ends_at timestamptz,ended_at timestamptz,timezone text,notes text);
    create table notification_preferences(user_id uuid, messages boolean default true, meeting_reminders boolean default true, client_bookings boolean default true);
    create table notifications(id uuid primary key default gen_random_uuid(),org_id uuid,user_id uuid,kind notification_kind,
      title text,body text,actor_id uuid,related_type text,related_id uuid,event_id text,metadata jsonb);
    create unique index notifications_user_event_unique on notifications(user_id,event_id) where event_id is not null;
    create function public.is_org_member(p_org uuid) returns boolean language sql stable security definer as $$
      select exists(select 1 from org_members where org_id=p_org and user_id=auth.uid() and status='active' and removed_at is null) $$;
    create function public.current_org_role(p_org uuid) returns text language sql stable security definer as $$
      select role from org_members where org_id=p_org and user_id=auth.uid() and status='active' and removed_at is null limit 1 $$;
  `);
  const notificationSql = readFileSync("supabase/migrations/20260909000200_notifications_functions_and_triggers.sql", "utf8");
  await db.exec(notificationSql.match(/create or replace function public.create_notification\([\s\S]*?\$\$;/)![0]);
  const migration = readFileSync("supabase/migrations/20261015000100_booking_alerts_and_email_jobs.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration); // repeatable forward rollout must not reset existing data
}, 120000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("truncate organizations,org_members,clients,meetings,notifications,notification_preferences,booking_email_jobs,booking_email_provider_events cascade;");
  await db.query("insert into organizations values($1),($2)", [org, foreign]);
  await db.query(`insert into org_members values($1,$2,'primary_admin','active',null),($1,$3,'administrator','active',null),
    ($1,$4,'team_member','active',null),($5,gen_random_uuid(),'administrator','active',null),
    ($1,gen_random_uuid(),'administrator','suspended',null),($1,gen_random_uuid(),'administrator','active',now())`, [org, primary, administrator, member, foreign]);
  await db.query("insert into clients values($1,$2,'QA client','qa@example.com')", [client, org]);
});

test("a new booking queues one confirmation five hours out without creating reschedule alerts", async () => {
  const m = await meeting();
  const jobs = await rows("select *,extract(epoch from due_at-now()) as delay from booking_email_jobs");
  expect(jobs).toHaveLength(1); expect(jobs[0]).toMatchObject({ meeting_id: m.id, kind: "confirmation", status: "pending" });
  expect(Number(jobs[0]!.delay)).toBeGreaterThan(17990); expect(Number(jobs[0]!.delay)).toBeLessThanOrEqual(18000);
  expect(await rows("select * from notifications")).toHaveLength(0);
});
test("short-notice bookings queue promptly, while past bookings do not queue", async () => {
  await meeting(2); await meeting(-2);
  const jobs = await rows("select extract(epoch from due_at-now()) as delay from booking_email_jobs");
  expect(jobs).toHaveLength(1); expect(Number(jobs[0]!.delay)).toBeLessThanOrEqual(0);
});
test("reschedule alerts reach only active same-org administrators and preserve one pending confirmation", async () => {
  const m = await meeting(); const before = (await rows("select * from booking_email_jobs"))[0]!;
  await db.query("update meetings set starts_at=starts_at+interval '1 day',ends_at=ends_at+interval '1 day',booking_uid='new-uid' where id=$1", [m.id]);
  const alerts = await rows("select * from notifications order by user_id");
  expect(alerts.map(a => a.user_id)).toEqual([primary, administrator]);
  expect(alerts[0]).toMatchObject({ title: "Client meeting rescheduled", related_id: m.id, related_type: "meeting" });
  expect(alerts[0]!.body).toContain("Asia/Manila"); expect(alerts[0]!.metadata.event).toBe("rescheduled");
  const jobs = await rows("select * from booking_email_jobs");
  expect(jobs).toHaveLength(1); expect(jobs[0]!.due_at).toEqual(before.due_at); expect(jobs[0]!.booking_version).toBe(1);
});
test("preferences, repeated updates and unrelated changes do not create duplicate or unwanted alerts", async () => {
  const m = await meeting(); await db.query("insert into notification_preferences(user_id,client_bookings) values($1,false)", [administrator]);
  await db.query("update meetings set booking_uid='new-uid' where id=$1", [m.id]);
  await db.query("update meetings set booking_uid='new-uid',notes='A note' where id=$1", [m.id]);
  expect(await rows("select * from notifications")).toHaveLength(1);
  expect((await rows("select booking_version from meetings"))[0]!.booking_version).toBe(1);
});
test("cancellation alerts are atomic and pending emails are skipped", async () => {
  const m = await meeting();
  await db.query("update meetings set status='cancelled' where id=$1", [m.id]);
  await db.query("update meetings set status='cancelled' where id=$1", [m.id]);
  expect((await rows("select * from booking_email_jobs"))[0]!.status).toBe("skipped");
  expect(await rows("select * from notifications where title='Client meeting cancelled'")).toHaveLength(2);
});
test("notification insertion failure rolls back meeting changes and email changes together", async () => {
  const m = await meeting();
  await db.exec("create function fail_alert() returns trigger language plpgsql as $$ begin raise exception 'QA alert failure'; end $$; create trigger fail_alert before insert on notifications for each row execute function fail_alert();");
  try {
    await expect(db.query("update meetings set booking_uid='not-saved' where id=$1", [m.id])).rejects.toThrow("QA alert failure");
    expect((await rows("select booking_uid,booking_version from meetings"))[0]).toMatchObject({ booking_uid: m.booking_uid, booking_version: 0 });
    expect((await rows("select booking_version from booking_email_jobs"))[0]!.booking_version).toBe(0);
  } finally { await db.exec("drop trigger fail_alert on notifications; drop function fail_alert();"); }
});
test("moving a pending meeting sooner brings its email forward", async () => {
  const m = await meeting(); await db.query("update meetings set starts_at=now()+interval '2 hours',ends_at=now()+interval '3 hours' where id=$1", [m.id]);
  expect(Number((await rows("select extract(epoch from due_at-now()) as delay from booking_email_jobs"))[0]!.delay)).toBeLessThanOrEqual(0);
});
test("claims do not overlap, stale leases recover and retry payloads stay immutable", async () => {
  await meeting(2);
  const job = (await rows("select * from claim_booking_email_jobs(now()-interval '1 day',3,'10000000-0000-4000-8000-000000000001')"))[0]!;
  expect(await rows("select * from claim_booking_email_jobs(now()-interval '1 day',3,'10000000-0000-4000-8000-000000000001')")).toHaveLength(0);
  await db.query("select freeze_booking_email_payload($1,$2,$3)", [job.id, job.lease_token, { message: "first" }]);
  await db.query("update booking_email_jobs set lease_until=now()-interval '1 second' where id=$1", [job.id]);
  const retry = (await rows("select * from claim_booking_email_jobs(now()-interval '1 day',3,'10000000-0000-4000-8000-000000000001')"))[0]!;
  expect(retry.attempts).toBe(2); expect(retry.lease_token).not.toBe(job.lease_token);
  expect((await rows("select freeze_booking_email_payload($1,$2,$3) as payload", [job.id, retry.lease_token, { message: "changed" }]))[0]!.payload).toEqual({ message: "first" });
  expect((await rows("select finish_booking_email_job($1,$2,'accepted','provider-stale') as ok", [job.id, job.lease_token]))[0]!.ok).toBe(false);
});
test("activation cutoff excludes old backlog", async () => {
  await meeting(2); expect(await rows("select * from claim_booking_email_jobs(now()+interval '1 hour',3,'10000000-0000-4000-8000-000000000001')")).toHaveLength(0);
});
test("the worker claims only its configured organization, leaving other tenants untouched", async () => {
  await meeting(2);
  const foreignClient = "30000000-0000-4000-8000-000000000002";
  await db.query("insert into clients values($1,$2,'Other client','other@example.com')", [foreignClient, foreign]);
  await db.query(`insert into meetings(org_id,client_id,booking_uid,meeting_type,status,title,starts_at,ends_at)
    values($1,$2,'foreign-uid','client','scheduled','Other appointment',now()+interval '2 hours',now()+interval '3 hours')`, [foreign, foreignClient]);
  const claimed = await rows("select * from claim_booking_email_jobs(now()-interval '1 day',3,$1)", [org]);
  expect(claimed).toHaveLength(1); expect(claimed[0]!.org_id).toBe(org);
  expect((await rows("select status from booking_email_jobs where org_id=$1", [foreign]))[0]!.status).toBe("pending");
});
test("internal meetings never generate client jobs or booking alerts", async () => {
  await db.query("insert into meetings(org_id,meeting_type,status,title,starts_at) values($1,'team_meeting','active','Internal',now()+interval '1 day')", [org]);
  expect(await rows("select * from booking_email_jobs")).toHaveLength(0); expect(await rows("select * from notifications")).toHaveLength(0);
});
test("rescheduling after an attempted confirmation queues updated details; superseded updates are skipped", async () => {
  const m = await meeting(2); const job = (await rows("select * from claim_booking_email_jobs(now()-interval '1 day',3,'10000000-0000-4000-8000-000000000001')"))[0]!;
  await db.query("select freeze_booking_email_payload($1,$2,$3)", [job.id, job.lease_token, { message: "frozen" }]);
  await db.query("select finish_booking_email_job($1,$2,'accepted','provider-1')", [job.id, job.lease_token]);
  await db.query("update meetings set booking_uid='changed-1' where id=$1", [m.id]);
  await db.query("update meetings set booking_uid='changed-2' where id=$1", [m.id]);
  const updates = await rows("select * from booking_email_jobs where kind='updated' order by booking_version");
  expect(updates.map(j => j.status)).toEqual(["skipped", "pending"]);
});
test("delivery events arriving before provider acceptance are retained and cannot be downgraded by a late sent event", async () => {
  await meeting(2); const job = (await rows("select * from claim_booking_email_jobs(now()-interval '1 day',3,'10000000-0000-4000-8000-000000000001')"))[0]!;
  await db.exec("select record_booking_email_provider_event('event-1','provider-1','email.delivered',now());");
  await db.query("select finish_booking_email_job($1,$2,'accepted','provider-1')", [job.id, job.lease_token]);
  expect((await rows("select status from booking_email_jobs"))[0]!.status).toBe("delivered");
  await db.exec("select record_booking_email_provider_event('event-2','provider-1','email.sent',now()); select record_booking_email_provider_event('event-2','provider-1','email.sent',now());");
  expect(await rows("select * from booking_email_provider_events")).toHaveLength(2);
  expect((await rows("select status from booking_email_jobs"))[0]!.status).toBe("delivered");
});
test("job access is read-only for same-org active administrators; members and outsiders see none", async () => {
  await meeting(2);
  expect(await asUser(administrator, "select id from booking_email_jobs")).toHaveLength(1);
  expect(await asUser(member, "select id from booking_email_jobs")).toHaveLength(0);
  expect(await asUser("20000000-0000-4000-8000-000000000099", "select id from booking_email_jobs")).toHaveLength(0);
  await expect(asUser(administrator, "update booking_email_jobs set status='accepted'")).rejects.toThrow(/permission denied/);
  await expect(asUser(administrator, "select * from claim_booking_email_jobs(now(),3,'10000000-0000-4000-8000-000000000001')")).rejects.toThrow(/permission denied/);
});

test("TypeScript worker sends test mail only to the test recipient and completes the real job once", async () => {
  const m = await meeting(2); const requests: unknown[] = [];
  const send = async (...args: Parameters<typeof import('../../lib/booking-email/resend').sendBookingEmail>) => { requests.push(args); return "provider-1"; };
  expect(await runBookingEmailWorker(store(), config, send)).toMatchObject({ claimed: 1, accepted: 1 });
  const job = (await rows("select * from booking_email_jobs"))[0]!;
  expect(job.status).toBe("accepted"); expect(job.payload.message.to).toEqual([config.testTo]);
  expect(job.payload.message.text).toContain(`/guest/meeting/${m.booking_uid}`);
  expect(await runBookingEmailWorker(store(), config, send)).toMatchObject({ claimed: 0 }); expect(requests).toHaveLength(1);
});
test("TypeScript worker retries transient failures with identical stored content and job identity", async () => {
  await meeting(2); const calls: unknown[] = [];
  const send = async (...args: Parameters<typeof import('../../lib/booking-email/resend').sendBookingEmail>) => {
    calls.push(args); if (calls.length === 1) throw new EmailSendError(true, "provider_network_error", true); return "provider-1";
  };
  expect(await runBookingEmailWorker(store(), config, send)).toMatchObject({ retry: 1 });
  await db.exec("update booking_email_jobs set due_at=now()-interval '1 second';");
  expect(await runBookingEmailWorker(store(), config, send)).toMatchObject({ accepted: 1 });
  expect(calls[0]).toEqual(calls[1]);
});
test("cancelled jobs do not call the provider", async () => {
  const m = await meeting(2); await db.query("update meetings set status='cancelled' where id=$1", [m.id]);
  const send = async () => { throw new Error("Must not send cancelled mail"); };
  expect(await runBookingEmailWorker(store(), config, send)).toMatchObject({ claimed: 0 });
});
test("cancellation after an ambiguous provider attempt holds the job for review without resending", async () => {
  const m = await meeting(2);
  await runBookingEmailWorker(store(), config, async () => { throw new EmailSendError(true, "provider_network_error", true); });
  await db.query("update meetings set status='cancelled' where id=$1", [m.id]);
  expect((await rows("select status from booking_email_jobs"))[0]!.status).toBe("review");
  expect(await runBookingEmailWorker(store(), config, async () => { throw new Error("Must not resend"); })).toMatchObject({ claimed: 0 });
});
test("pending confirmation renders the latest rescheduled link and time", async () => {
  const m = await meeting(2); await db.query("update meetings set booking_uid='latest-uid', starts_at=now()+interval '3 hours' where id=$1", [m.id]);
  let text = "";
  await runBookingEmailWorker(store(), config, async message => { text = message.text; return "provider-1"; });
  expect(text).toContain("/guest/meeting/latest-uid"); expect(text).not.toContain(m.booking_uid);
});
test("a reschedule after provider submission sends separate updated details", async () => {
  const m = await meeting(2); let count = 0; const subjects: string[] = [];
  const send = async (message: { subject: string }) => { subjects.push(message.subject); return `provider-${++count}`; };
  await runBookingEmailWorker(store(), config, send);
  await db.query("update meetings set booking_uid='latest-uid' where id=$1", [m.id]);
  expect(await runBookingEmailWorker(store(), config, send)).toMatchObject({ accepted: 1 });
  expect(subjects[1]).toContain("Updated appointment");
});
test("an old unresolved payload is reviewed after reschedule and only updated details are sent", async () => {
  const m = await meeting(2);
  await runBookingEmailWorker(store(), config, async () => { throw new EmailSendError(true, "provider_network_error", true); });
  await db.query("update meetings set booking_uid='latest-uid' where id=$1", [m.id]);
  await db.exec("update booking_email_jobs set due_at=now()-interval '1 second';");
  const texts: string[] = [];
  const result = await runBookingEmailWorker(store(), config, async message => { texts.push(message.text); return "provider-updated"; });
  expect(result).toMatchObject({ review: 1, accepted: 1 }); expect(texts).toHaveLength(1); expect(texts[0]).toContain("latest-uid");
});
test("changing from test to live never reuses a frozen test message", async () => {
  await meeting(2);
  await runBookingEmailWorker(store(), config, async () => { throw new EmailSendError(true, "provider_network_error", true); });
  await db.exec("update booking_email_jobs set due_at=now()-interval '1 second';");
  const result = await runBookingEmailWorker(store(), { ...config, mode: "live" }, async () => { throw new Error("Must not resend test content live"); });
  expect(result).toMatchObject({ review: 1 });
});
test("provider ambiguity outside the safe idempotency window is held for review", async () => {
  await meeting(2); await db.exec("update booking_email_jobs set first_attempt_at=now()-interval '21 hours';");
  expect(await runBookingEmailWorker(store(), config, async () => { throw new Error("Must not send"); })).toMatchObject({ review: 1 });
});
test("a cancellation between worker reads prevents an outbound send", async () => {
  const m = await meeting(2); const clientStore = store(); const originalFrom = clientStore.from.bind(clientStore);
  let meetingReads = 0;
  clientStore.from = ((table: string) => {
    const query = originalFrom(table) as any; // fixture-only transport exposes maybeSingle directly
    const originalSingle = query.maybeSingle.bind(query);
    query.maybeSingle = (async () => {
      if (table === "meetings" && ++meetingReads === 2) await db.query("update meetings set status='cancelled' where id=$1", [m.id]);
      return originalSingle();
    }) as typeof query.maybeSingle;
    return query;
  }) as typeof clientStore.from;
  const result = await runBookingEmailWorker(clientStore, config, async () => { throw new Error("Must not send"); });
  expect(result).toMatchObject({ skipped: 1 });
});
