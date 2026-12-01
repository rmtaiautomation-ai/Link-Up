import "server-only";
import { createHmac, createSign, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type FirebaseServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

let cachedToken: { accessToken: string; expiresAtMs: number; clientEmail: string } | null = null;

export function getFirebaseServiceAccount(): FirebaseServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      project_id?: unknown;
      client_email?: unknown;
      private_key?: unknown;
    };
    if (
      typeof parsed.project_id !== "string" ||
      !parsed.project_id.trim() ||
      typeof parsed.client_email !== "string" ||
      !parsed.client_email.includes("@") ||
      typeof parsed.private_key !== "string" ||
      !parsed.private_key.includes("PRIVATE KEY")
    ) {
      return null;
    }
    return {
      projectId: parsed.project_id.trim(),
      clientEmail: parsed.client_email.trim(),
      privateKey: parsed.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function getFcmAccessToken(account: FirebaseServiceAccount): Promise<string> {
  const nowMs = Date.now();
  if (
    cachedToken &&
    cachedToken.clientEmail === account.clientEmail &&
    cachedToken.expiresAtMs - nowMs > 5 * 60_000
  ) {
    return cachedToken.accessToken;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: account.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );

  const unsigned = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(account.privateKey));
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error(`FCM OAuth failed: ${res.status}`);
  }
  const tokenJson = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error("Missing FCM access_token");
  }

  cachedToken = {
    accessToken: tokenJson.access_token,
    expiresAtMs: nowMs + (tokenJson.expires_in ?? 3600) * 1000,
    clientEmail: account.clientEmail,
  };
  return cachedToken.accessToken;
}

/**
 * Generates a short-lived HMAC token bound to a specific callSignalId + action
 * so the Android lock-screen "Decline" button can decline a ringing call directly
 * without needing browser cookies when the app is closed.
 */
export function signNativeCallActionToken(
  signalId: string,
  calleeId: string,
  action: "decline",
  expiresAtMs: number,
): string | null {
  const account = getFirebaseServiceAccount();
  const secret = account?.privateKey || process.env.CALL_PUSH_PRIVATE_KEY?.trim();
  if (!secret) return null;
  const mac = createHmac("sha256", secret)
    .update(`${signalId}:${calleeId}:${action}:${expiresAtMs}`)
    .digest("base64url");
  return `${expiresAtMs}.${mac}`;
}

export function verifyNativeCallActionToken(
  token: string,
  signalId: string,
  calleeId: string,
  action: "decline",
): boolean {
  const account = getFirebaseServiceAccount();
  const secret = account?.privateKey || process.env.CALL_PUSH_PRIVATE_KEY?.trim();
  if (!secret || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const expiresAtMs = Number(parts[0]);
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs + 15_000) return false;

  const expected = createHmac("sha256", secret)
    .update(`${signalId}:${calleeId}:${action}:${expiresAtMs}`)
    .digest("base64url");
  const a = Buffer.from(parts[1]!);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function sendFcmDataMessage(
  account: FirebaseServiceAccount,
  accessToken: string,
  fcmToken: string,
  data: Record<string, string>,
  ttlSeconds: number,
): Promise<{ ok: boolean; unregistered: boolean }> {
  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          android: {
            priority: "HIGH",
            ttl: `${Math.max(5, Math.min(60, ttlSeconds))}s`,
          },
          data,
        },
      }),
      signal: AbortSignal.timeout(5000),
    },
  );

  if (res.ok) return { ok: true, unregistered: false };
  let unregistered = res.status === 404 || res.status === 410;
  if (!unregistered && res.status === 400) {
    const text = await res.text().catch(() => "");
    if (text.includes("UNREGISTERED")) unregistered = true;
  }
  return { ok: false, unregistered };
}

/**
 * Sends high-priority FCM data messages to all registered Android (.apk) devices
 * for every ringing callee on this meeting so phones wake up and ring continuously
 * alongside PC/laptop Web Push.
 */
export async function deliverNativeCallPush(meetingId: string, callerId: string) {
  const account = getFirebaseServiceAccount();
  if (!account) return;

  const client = createAdminClient();
  const cutoff = new Date(Date.now() - 60_000).toISOString();

  const [{ data: callerProfile }, { data: signals }] = await Promise.all([
    client.from("profiles").select("full_name").eq("id", callerId).maybeSingle(),
    client
      .from("call_signals")
      .select("id, callee_id, created_at")
      .eq("meeting_id", meetingId)
      .eq("caller_id", callerId)
      .eq("status", "ringing")
      .gte("created_at", cutoff),
  ]);

  if (!signals || signals.length === 0) return;

  const calleeIds = [...new Set(signals.map((s) => s.callee_id))];
  const { data: devices } = await client
    .from("native_call_push_devices")
    .select("id, user_id, fcm_token")
    .in("user_id", calleeIds);

  if (!devices || devices.length === 0) return;

  const accessToken = await getFcmAccessToken(account);
  const callerName = (callerProfile?.full_name || "Someone").slice(0, 96);
  const signalByCallee = new Map(signals.map((s) => [s.callee_id, s]));

  await Promise.all(
    devices.map(async (device) => {
      const sig = signalByCallee.get(device.user_id);
      if (!sig) return;
      const expiresAtMs = Date.parse(sig.created_at) + 60_000;
      const ttl = Math.floor((expiresAtMs - Date.now()) / 1000);
      if (!Number.isFinite(ttl) || ttl < 2) return;

      const declineToken =
        signNativeCallActionToken(sig.id, sig.callee_id, "decline", expiresAtMs) ?? "";

      try {
        const result = await sendFcmDataMessage(
          account,
          accessToken,
          device.fcm_token,
          {
            type: "incoming_call",
            callId: sig.id,
            meetingId,
            callerName,
            expiresAt: String(expiresAtMs),
            declineToken,
          },
          ttl,
        );
        if (result.unregistered) {
          await client
            .from("native_call_push_devices")
            .delete()
            .eq("id", device.id)
            .eq("fcm_token", device.fcm_token);
        }
      } catch {
        /* non-blocking */
      }
    }),
  );
}

/**
 * Sends an instant high-priority "end_call" signal to all Android (.apk) devices of
 * the callee so answering/declining on PC (or caller hangup) stops phone ringing in <1s.
 */
export async function deliverNativeCallEndPush(signalId: string, calleeId: string) {
  const account = getFirebaseServiceAccount();
  if (!account) return;

  const client = createAdminClient();
  const { data: devices } = await client
    .from("native_call_push_devices")
    .select("id, fcm_token")
    .eq("user_id", calleeId);

  if (!devices || devices.length === 0) return;

  const accessToken = await getFcmAccessToken(account);
  await Promise.all(
    devices.map(async (device) => {
      try {
        const result = await sendFcmDataMessage(
          account,
          accessToken,
          device.fcm_token,
          {
            type: "end_call",
            callId: signalId,
          },
          30,
        );
        if (result.unregistered) {
          await client
            .from("native_call_push_devices")
            .delete()
            .eq("id", device.id)
            .eq("fcm_token", device.fcm_token);
        }
      } catch {
        /* non-blocking */
      }
    }),
  );
}

export function scheduleNativeCallEnd(signalId: string, calleeId: string) {
  if (!getFirebaseServiceAccount()) return;
  after(async () => {
    try {
      await deliverNativeCallEndPush(signalId, calleeId);
    } catch {
      /* ignore */
    }
  });
}
