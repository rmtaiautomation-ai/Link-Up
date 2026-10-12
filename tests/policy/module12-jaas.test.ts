import { generateKeyPairSync } from "node:crypto";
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
