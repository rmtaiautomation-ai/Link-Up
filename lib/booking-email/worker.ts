import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BookingEmailConfig } from "./config";
import { buildBookingEmail, type BookingEmailMessage } from "./template";
import { EmailSendError, sendBookingEmail } from "./resend";

type Job = {
  id: string; org_id: string; meeting_id: string; kind: "confirmation" | "updated";
  booking_version: number; lease_token: string; attempts: number; first_attempt_at: string;
  payload: { message: BookingEmailMessage; bookingVersion: number; mode: "test" | "live" } | null;
};
type Meeting = {
  id: string; org_id: string; client_id: string; booking_uid: string | null; booking_version: number;
  title: string; starts_at: string | null; ends_at: string | null; ended_at: string | null;
  status: string; timezone: string | null;
};
const eligible = (m: Meeting | null, now: number) => Boolean(m && m.booking_uid &&
  ["scheduled", "waiting"].includes(m.status) && !m.ended_at && m.starts_at && Date.parse(m.starts_at) > now);

export async function runBookingEmailWorker(db: SupabaseClient, config: BookingEmailConfig,
  send = sendBookingEmail, clock: () => number = Date.now) {
  const { data: jobs, error } = await db.rpc("claim_booking_email_jobs", { p_created_after: config.startAt, p_limit: 3, p_org_id: config.orgId });
  if (error) throw new Error("Email job storage unavailable. Apply the booking email migration.");
  const counts = { claimed: 0, accepted: 0, skipped: 0, retry: 0, failed: 0, review: 0 };
  for (const job of (jobs ?? []) as Job[]) {
    if (job.org_id !== config.orgId) throw new Error("Email storage returned a job outside the configured organization.");
    counts.claimed++;
    const finish = async (status: "accepted" | "skipped" | "retry" | "failed" | "review", options: {
      providerId?: string; error?: string; retryAt?: string;
    } = {}) => {
      const result = await db.rpc("finish_booking_email_job", { p_id: job.id, p_lease: job.lease_token, p_status: status,
        p_provider_id: options.providerId ?? null, p_error: options.error ?? null, p_retry_at: options.retryAt ?? null });
      if (result.error || result.data !== true) throw new Error("Could not record email worker result.");
      counts[status]++;
    };
    const readMeeting = async () => {
      const result = await db.from("meetings").select("id, org_id, client_id, booking_uid, booking_version, title, starts_at, ends_at, ended_at, status, timezone")
        .eq("id", job.meeting_id).eq("org_id", job.org_id).maybeSingle();
      if (result.error) throw new EmailSendError(true, "booking_read_failed");
      return result.data as Meeting | null;
    };
    try {
      if (job.attempts > 8 || clock() - Date.parse(job.first_attempt_at) > 20 * 3600000) {
        // Resend retains idempotency keys for 24 hours. Never silently resend an
        // unresolved attempt outside that window; require an administrator review.
        await finish("review", { error: "Retry safety limit reached. Check provider delivery before retrying manually." });
        continue;
      }
      const meeting = await readMeeting();
      if (!eligible(meeting, clock())) {
        await finish(job.payload && job.attempts > 1 ? "review" : "skipped", { error: "Booking is no longer upcoming; check provider delivery if a prior attempt was unresolved." }); continue;
      }
      if (!job.payload && job.booking_version !== meeting!.booking_version) {
        await finish("skipped", { error: "Superseded by a newer booking update." }); continue;
      }
      const client = await db.from("clients").select("name, email").eq("id", meeting!.client_id).eq("org_id", job.org_id).maybeSingle();
      if (client.error) throw new EmailSendError(true, "recipient_read_failed");
      if (!client.data || !z.email().safeParse(client.data.email).success) {
        await finish("failed", { error: "Client email address is unavailable or invalid." }); continue;
      }
      let payload = job.payload;
      if (!payload) {
        const envelope = { bookingVersion: meeting!.booking_version, mode: config.mode,
          message: buildBookingEmail({ clientName: client.data.name, title: meeting!.title,
            startsAt: meeting!.starts_at!, endsAt: meeting!.ends_at, timezone: meeting!.timezone, bookingUid: meeting!.booking_uid! },
          { kind: job.kind, siteUrl: config.siteUrl, from: config.from, to: config.mode === "test" ? config.testTo! : client.data.email,
            replyTo: config.replyTo }) };
        const frozen = await db.rpc("freeze_booking_email_payload", { p_id: job.id, p_lease: job.lease_token, p_payload: envelope });
        if (frozen.error || !frozen.data) throw new Error("Could not reserve email payload.");
        payload = frozen.data as NonNullable<Job["payload"]>;
      }
      if (payload.mode !== config.mode || (config.mode === "test" && payload.message.to[0] !== config.testTo)) {
        await finish("review", { error: "Sending mode or test recipient changed after an attempt. Review this job." }); continue;
      }
      // Check again after freezing. A lifecycle update may have happened while
      // reading the recipient; do not knowingly send an obsolete guest link.
      const latest = await readMeeting();
      if (!eligible(latest, clock()) || latest!.booking_version !== payload.bookingVersion ||
          latest!.client_id !== meeting!.client_id || payload.message.to.length !== 1 ||
          (config.mode === "live" && payload.message.to[0] !== client.data.email)) {
        await finish(job.attempts > 1 ? "review" : "skipped", { error: "Booking or recipient changed before sending." }); continue;
      }
      const providerId = await send(payload.message, config.apiKey, job.id);
      // If recording fails after provider acceptance, leave the lease for recovery.
      // A retry reuses the frozen content and the same provider idempotency key.
      await finish("accepted", { providerId });
    } catch (error) {
      if (!(error instanceof EmailSendError)) throw error;
      if (error.retryable && job.attempts < 8) {
        await finish("retry", { error: error.code, retryAt: new Date(clock() + Math.min(3600, 60 * 2 ** (job.attempts - 1)) * 1000).toISOString() });
      } else await finish(error.ambiguous ? "review" : "failed", { error: error.code });
    }
  }
  return counts;
}
