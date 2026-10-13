import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { beforeAll, afterAll, expect, test, vi } from "vitest";
import { generateJaasJwt } from "@/lib/meetings/jaas-jwt";

beforeAll(() => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  vi.stubEnv("NEXT_PUBLIC_JAAS_APP_ID", "qa-app");
  vi.stubEnv("JAAS_API_KEY_ID", "qa-key");
  vi.stubEnv("JAAS_PRIVATE_KEY", privateKey.export({ type: "pkcs8", format: "pem" }).toString());
});
afterAll(() => vi.unstubAllEnvs());
test("JaaS users are not moderators unless explicitly authorized", () => {
  const token = generateJaasJwt({ roomId: "qa-room", user: { id: "qa-user", name: "QA", email: "qa@example.com" } });
  expect(token).toBeTruthy();
  const claims = JSON.parse(Buffer.from(token!.split(".")[1]!, "base64url").toString());
  expect(claims.context.user.moderator).toBe(false);
  expect(claims.room).toBe("qa-room");
});
test("an explicitly authorized moderator retains the capability", () => {
  const token = generateJaasJwt({ roomId: "qa-room", user: { id: "qa-host", name: "QA", email: "qa@example.com", isModerator: true } });
  const claims = JSON.parse(Buffer.from(token!.split(".")[1]!, "base64url").toString());
  expect(claims.context.user.moderator).toBe(true);
});

test("guest JWT is signed, expires in ten minutes and has no moderator or privileged features", () => {
  const now = Math.floor(Date.now() / 1000);
  const token = generateJaasJwt({ roomId: "host-room", ttlSeconds: 600,
    user: { id: "qa-guest", name: "Guest", email: "", isModerator: false, isGuest: true } });
  const claims = JSON.parse(Buffer.from(token!.split(".")[1]!, "base64url").toString());
  expect(claims.room).toBe("host-room");
  expect(claims.context.user.moderator).toBe(false);
  expect(claims.exp).toBeGreaterThanOrEqual(now + 600);
  expect(claims.exp).toBeLessThanOrEqual(now + 601);
  expect(Object.values(claims.context.features)).toEqual(["false", "false", "false", "false"]);
  const [header, payload, signature] = token!.split(".");
  expect(verify("RSA-SHA256", Buffer.from(`${header}.${payload}`), createPublicKey(process.env.JAAS_PRIVATE_KEY!), Buffer.from(signature!, "base64url"))).toBe(true);
});
