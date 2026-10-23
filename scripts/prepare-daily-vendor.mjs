import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

// Creates private QA configuration only. No credentials are printed, no provider
// requests are made, and .env.local / production configuration are not changed.
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Supply the owner-controlled QA attendee email as the only argument.");
const dir = "test-results/daily-calcom-vendor";
if (existsSync(`${dir}/config.json`)) throw new Error("Existing session found. Inspect its cleanup status before preparing another one.");
mkdirSync(dir, { recursive: true });
const secret = randomBytes(32).toString("hex");
writeFileSync(`${dir}/config.json`, JSON.stringify({ orgId: randomUUID(), runId: randomUUID().slice(0, 8),
  secret, email, eventSlug: "daily-phase4-qa" }), { flag: "wx" });
writeFileSync(`${dir}/webhook-secret.txt`, secret + "\n", { flag: "wx" });
console.log("Prepared ignored test-results/daily-calcom-vendor/config.json and webhook-secret.txt. No external changes made.");
