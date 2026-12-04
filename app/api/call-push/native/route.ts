import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getFirebaseServiceAccount } from "@/lib/push/fcm";

export const runtime = "nodejs";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const registerSchema = z.object({
  action: z.literal("register"),
  fcmToken: z.string().min(32).max(4096).regex(/^[^\s]+$/),
  platform: z.literal("android").default("android"),
});

const statusSchema = z.object({
  action: z.literal("status"),
  fcmToken: z.string().min(32).max(4096).regex(/^[^\s]+$/),
});

const disableSchema = z.object({
  action: z.literal("disable"),
  fcmToken: z.string().min(32).max(4096).regex(/^[^\s]+$/).optional(),
});

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return json({ error: "Invalid origin." }, 403);
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "JSON required." }, 415);
  }
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return json({ error: "Sign in to register mobile call alerts." }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  const client = await createClient();

  const regParsed = registerSchema.safeParse(body);
  if (regParsed.success) {
    if (!getFirebaseServiceAccount()) {
      return json({ error: "Native call push is not configured yet." }, 503);
    }
    const { error } = await client.rpc("register_native_call_push", {
      p_fcm_token: regParsed.data.fcmToken,
      p_platform: regParsed.data.platform,
    });
    if (error) {
      return json({ error: "Could not register Android call alerts." }, 409);
    }
    return json({ registered: true });
  }

  const statusParsed = statusSchema.safeParse(body);
  if (statusParsed.success) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("native_call_push_devices")
      .select("id, updated_at")
      .eq("user_id", access.viewer.userId)
      .eq("fcm_token", statusParsed.data.fcmToken)
      .maybeSingle();
    return json({
      registered: Boolean(data?.id),
      updatedAt: data?.updated_at ?? null,
    });
  }

  const disParsed = disableSchema.safeParse(body);
  if (disParsed.success) {
    const { error } = await client.rpc("disable_native_call_push", {
      p_fcm_token: disParsed.data.fcmToken ?? null,
    });
    if (error) {
      return json({ error: "Could not disable Android call alerts." }, 409);
    }
    return json({ registered: false });
  }

  return json({ error: "Invalid request." }, 400);
}
