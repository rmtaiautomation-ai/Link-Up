import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

const mocks = vi.hoisted(() => ({
  accessKind: "allowed" as "allowed" | "signed-out",
  rpc: vi.fn(),
  adminSignal: null as null | {
    id: string;
    callee_id: string;
    meeting_id: string;
    status: string;
    meetings: { meeting_type: string };
  },
  signalUpdateEq2: vi.fn(),
  meetingUpdateEq2: vi.fn(),
}));

vi.mock("next/server", () => ({
  after: (fn: () => void) => {
    void fn();
  },
}));

vi.mock("@/lib/auth/access", () => ({
  getAccessState: async () => ({ kind: mocks.accessKind }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: mocks.rpc,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "call_signals") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mocks.adminSignal, error: null }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: mocks.signalUpdateEq2,
            }),
          }),
        };
      }
      if (table === "meetings") {
        return {
          update: () => ({
            eq: () => ({
              eq: mocks.meetingUpdateEq2,
            }),
          }),
        };
      }
      if (table === "native_call_push_devices") {
        return {
          select: () => ({
            eq: async () => ({ data: [], error: null }),
          }),
        };
      }
      return {};
    },
  }),
}));

import {
  getFirebaseServiceAccount,
  signNativeCallActionToken,
  verifyNativeCallActionToken,
} from "@/lib/push/fcm";
import { POST as registerNativePost } from "@/app/api/call-push/native/route";
import { POST as nativeActionPost } from "@/app/api/call-push/native-action/route";

describe("Native Android (.apk) FCM multi-device call push", () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  beforeEach(() => {
    mocks.accessKind = "allowed";
    mocks.rpc.mockReset().mockResolvedValue({ error: null });
    mocks.signalUpdateEq2.mockReset().mockResolvedValue({ error: null });
    mocks.meetingUpdateEq2.mockReset().mockResolvedValue({ error: null });
    mocks.adminSignal = null;

    vi.stubEnv(
      "FIREBASE_SERVICE_ACCOUNT_JSON",
      JSON.stringify({
        project_id: "linkup-98935",
        client_email: "firebase-adminsdk@linkup-98935.iam.gserviceaccount.com",
        private_key: pem,
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("parses Firebase service account JSON cleanly", () => {
    const account = getFirebaseServiceAccount();
    expect(account).not.toBeNull();
    expect(account?.projectId).toBe("linkup-98935");
  });

  test("registers Android FCM token for authenticated session", async () => {
    const token = "fcm_android_device_token_" + "x".repeat(40);
    const req = new Request("https://link-up-umber-zeta.vercel.app/api/call-push/native", {
      method: "POST",
      headers: {
        origin: "https://link-up-umber-zeta.vercel.app",
        "content-type": "application/json",
      },
      body: JSON.stringify({ action: "register", fcmToken: token, platform: "android" }),
    });

    const res = await registerNativePost(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ registered: true });
    expect(mocks.rpc).toHaveBeenCalledWith("register_native_call_push", {
      p_fcm_token: token,
      p_platform: "android",
    });
  });

  test("authenticates lock-screen Decline via per-call HMAC token and rejects tampered tokens", async () => {
    const signalId = "11111111-1111-4111-8111-111111111111";
    const calleeId = "22222222-2222-4222-8222-222222222222";
    const meetingId = "33333333-3333-4333-8333-333333333333";
    const expiresAt = Date.now() + 45_000;

    const validToken = signNativeCallActionToken(signalId, calleeId, "decline", expiresAt);
    expect(validToken).toBeTruthy();
    expect(verifyNativeCallActionToken(validToken!, signalId, calleeId, "decline")).toBe(true);
    expect(verifyNativeCallActionToken(validToken! + "bad", signalId, calleeId, "decline")).toBe(false);

    mocks.adminSignal = {
      id: signalId,
      callee_id: calleeId,
      meeting_id: meetingId,
      status: "ringing",
      meetings: { meeting_type: "call" },
    };

    const badRes = await nativeActionPost(
      new Request("https://link-up-umber-zeta.vercel.app/api/call-push/native-action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ callId: signalId, action: "decline", token: "0.invalidtokenvalue" }),
      }),
    );
    expect(badRes.status).toBe(401);

    const goodRes = await nativeActionPost(
      new Request("https://link-up-umber-zeta.vercel.app/api/call-push/native-action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ callId: signalId, action: "decline", token: validToken }),
      }),
    );
    expect(goodRes.status).toBe(200);
    expect(mocks.signalUpdateEq2).toHaveBeenCalledOnce();
    expect(mocks.meetingUpdateEq2).toHaveBeenCalledOnce();
  });
});
