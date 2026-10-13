import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

let cachedPrivateKey: string | null = null;

function getPrivateKey(): string | null {
  if (cachedPrivateKey) return cachedPrivateKey;

  // 1. Try environment variable
  if (process.env.JAAS_PRIVATE_KEY) {
    cachedPrivateKey = process.env.JAAS_PRIVATE_KEY.replace(/\\n/g, "\n");
    return cachedPrivateKey;
  }

  // 2. Try keys/jaas_private.pk on disk
  try {
    const keyPath = path.join(process.cwd(), "keys", "jaas_private.pk");
    if (fs.existsSync(keyPath)) {
      cachedPrivateKey = fs.readFileSync(keyPath, "utf8");
      return cachedPrivateKey;
    }
  } catch (err) {
    console.warn("Could not read jaas_private.pk from keys directory:", err);
  }

  return null;
}

export function generateJaasJwt({
  roomId,
  user,
  ttlSeconds = 7200,
}: {
  roomId: string;
  ttlSeconds?: number;
  user: {
    id: string;
    name: string;
    email: string;
    avatar?: string;
    isModerator?: boolean;
    isGuest?: boolean;
  };
}): string | null {
  const appId = process.env.NEXT_PUBLIC_JAAS_APP_ID;
  const keyId = process.env.JAAS_API_KEY_ID;
  const privateKey = getPrivateKey();

  if (!appId || !keyId || !privateKey) {
    return null;
  }

  try {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + Math.max(60, Math.min(ttlSeconds, 7200));

    // Format kid as required by 8x8 JaaS: "appId/keyId"
    const fullKid = keyId.startsWith(appId) ? keyId : `${appId}/${keyId}`;

    const header = {
      alg: "RS256",
      typ: "JWT",
      kid: fullKid,
    };

    const payload = {
      aud: "jitsi",
      iss: "chat",
      sub: appId,
      room: roomId,
      exp,
      nbf: now - 10,
      context: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          avatar: user.avatar || "",
          moderator: user.isModerator ?? false,
        },
        features: {
          recording: user.isGuest ? "false" : "true",
          livestreaming: user.isGuest ? "false" : "true",
          transcription: user.isGuest ? "false" : "true",
          "outbound-call": user.isGuest ? "false" : "true",
        },
      },
    };

    const b64Url = (obj: object | Buffer | string) => {
      const buf =
        typeof obj === "string"
          ? Buffer.from(obj)
          : Buffer.isBuffer(obj)
          ? obj
          : Buffer.from(JSON.stringify(obj));
      return buf.toString("base64url");
    };

    const encodedHeader = b64Url(header);
    const encodedPayload = b64Url(payload);
    const data = `${encodedHeader}.${encodedPayload}`;

    const signer = crypto.createSign("RSA-SHA256");
    signer.update(data);
    const signature = signer.sign(privateKey, "base64url");

    return `${data}.${signature}`;
  } catch (err) {
    console.error("Failed to generate 8x8 JaaS JWT:", err);
    return null;
  }
}
