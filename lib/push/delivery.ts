import "server-only";
import { after } from "next/server";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushConfig } from "./config";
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
      const ttl = Math.min(35, Math.floor((expiresAt - Date.now()) / 1000));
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
  if (!pushConfig()) return;
  let attempted = false;
  after(async () => {
    if (attempted) return;
    attempted = true;
    try { await deliverCallPush(meetingId, callerId); }
    catch { console.warn("Call push: delivery unavailable. Existing call remains active."); }
  });
}
