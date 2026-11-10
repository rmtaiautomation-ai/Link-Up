import * as webpush from "web-push";
import { createECDH, randomBytes } from "node:crypto";
import { expect, test } from "vitest";

test("installed protocol library signs and encrypts an actual request without an external service", () => {
  const vapid = webpush.generateVAPIDKeys();
  const device = createECDH("prime256v1"); device.generateKeys();
  const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/fixture", keys: {
    p256dh: device.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url"),
  } };
  const result = webpush.generateRequestDetails(subscription, "PRIVATE_PAYLOAD_CANARY", {
    TTL: 30, urgency: "high", vapidDetails: { subject: "https://robots-helper-two.vercel.app", publicKey: vapid.publicKey, privateKey: vapid.privateKey },
  });
  expect(result.method).toBe("POST");
  expect(result.headers.Authorization).toMatch(/^vapid /);
  expect(result.headers["Content-Encoding"]).toBe("aes128gcm");
  expect(result.body?.toString()).not.toContain("PRIVATE_PAYLOAD_CANARY");
  expect(typeof webpush.sendNotification).toBe("function");
});
