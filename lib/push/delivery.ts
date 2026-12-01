import "server-only";
import { after } from "next/server";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushConfig } from "./config";
import { deliverNativeCallPush, getFirebaseServiceAccount } from "./fcm";
import { validPushEndpoint } from "./validation";

type Target = { subscription_id: string; endpoint: string; p256dh: string; auth_key: string; signal_id: string; expires_at: string };
type Dependencies = { client: ReturnType<typeof createAdminClient>; send: typeof webpush.sendNotification };
export async function deliverCallPush(meetingId: string, callerId: string, dependencies?: Dependencies) {
  const config = pushConfig();
  if (!config) return;
  const client = dependencies?.client ?? createAdminClient();
  const send = dependencies?.send ?? webpush.sendNotification;
  const { data, error } = await client.rpc("claim_call_push_targets", { p_meeting_id: meetingId, p_caller_id: callerId })
    .abortSignal(AbortSignal.timeout(5000));
  if (error) { console.warn("Call push: targets unavailable."); return; }
  const targets = (data ?? []) as Target[];
  const deadline = Date.now() + 20_000;
  let sent = 0, failed = 0;
  // Bound concurrency and wall time. No persistent queue, blind retries or caller wait.
  for (let i = 0; i < targets.length && Date.now() < deadline; i += 5) {
    await Promise.all(targets.slice(i, i + 5).map(async target => {
      const expiresAt = Date.parse(target.expires_at);
      const ttl = Math.min(60, Math.floor((expiresAt - Date.now()) / 1000));
      if (!Number.isFinite(ttl) || ttl < 1 || !validPushEndpoint(target.endpoint)) return;
      try {
        await send({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth_key } },
          JSON.stringify({ v: 1, callId: target.signal_id, expiresAt }), {
            TTL: ttl, urgency: "high", timeout: Math.min(5000, deadline - Date.now()),
            vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
          });
        sent++;
      } catch (error) {
        failed++;
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // Guard the deletion against a concurrent subscription renewal.
          await client.from("call_push_subscriptions").delete().eq("id", target.subscription_id)
            .eq("endpoint", target.endpoint).eq("p256dh", target.p256dh).eq("auth_key", target.auth_key)
            .abortSignal(AbortSignal.timeout(2000));
        }
      }
    }));
  }
  // Never log routing secrets, push-provider error bodies, account or meeting details.
  console.info("Call push dispatch", { selected: targets.length, sent, failed });
}

export function scheduleCallPush(meetingId: string, callerId: string) {
  const hasWebPush = Boolean(pushConfig());
  const hasNativeFcm = Boolean(getFirebaseServiceAccount());
  if (!hasWebPush && !hasNativeFcm) return;
  let attempted = false;
  after(async () => {
    if (attempted) return;
    attempted = true;
    await Promise.allSettled([
      hasWebPush ? deliverCallPush(meetingId, callerId) : Promise.resolve(),
      hasNativeFcm ? deliverNativeCallPush(meetingId, callerId) : Promise.resolve(),
    ]);
  });
}

/**
 * Re-sends a high-priority Web Push ring pulse for any still-ringing call signals on
 * this meeting so a locked/closed phone continues chiming and vibrating every ~6s
 * while the caller is waiting, stopping immediately once answered, declined, or ended.
 */
export async function deliverRingingCallPushPulse(meetingId: string, callerId: string) {
  if (getFirebaseServiceAccount()) {
    void deliverNativeCallPush(meetingId, callerId).catch(() => {});
  }
  const config = pushConfig();
  if (!config) return;
  const client = createAdminClient();
  const cutoff = new Date(Date.now() - 60_000).toISOString();

  const { data: meeting } = await client
    .from("meetings")
    .select("id, status, ended_at")
    .eq("id", meetingId)
    .eq("host_id", callerId)
    .maybeSingle();

  if (!meeting || meeting.ended_at || !["ringing", "active"].includes(meeting.status)) return;

  const { data: signals } = await client
    .from("call_signals")
    .select("id, callee_id, created_at")
    .eq("meeting_id", meetingId)
    .eq("caller_id", callerId)
    .eq("status", "ringing")
    .gte("created_at", cutoff);

  if (!signals || signals.length === 0) return;

  const calleeIds = signals.map((s) => s.callee_id);
  const { data: subs } = await client
    .from("call_push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth_key")
    .in("user_id", calleeIds);

  if (!subs || subs.length === 0) return;

  const signalByCallee = new Map(signals.map((s) => [s.callee_id, s]));
  const deadline = Date.now() + 5_000;

  await Promise.all(
    subs.map(async (sub) => {
      const sig = signalByCallee.get(sub.user_id);
      if (!sig || !validPushEndpoint(sub.endpoint)) return;
      const expiresAt = Date.parse(sig.created_at) + 60_000;
      const ttl = Math.min(30, Math.floor((expiresAt - Date.now()) / 1000));
      if (!Number.isFinite(ttl) || ttl < 2) return;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
          JSON.stringify({ v: 1, callId: sig.id, expiresAt }),
          {
            TTL: ttl,
            urgency: "high",
            timeout: Math.max(1000, deadline - Date.now()),
            vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
          },
        );
      } catch {
        /* ignore transient pulse errors */
      }
    }),
  );
}
