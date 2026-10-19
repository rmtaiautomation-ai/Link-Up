// Dedicated real-provider acceptance. Owns one disposable fixture world and
// reuses the production-server runner. Never overlap other fixture suites.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { buildWorld, tearDownWorld, admin } from "../tests/policy/fixtures.ts";

const { error: schemaError } = await admin.from("meetings").select("last_activity_at,company_sync_pending").limit(0);
if (schemaError) throw new Error("Candidate hosted schema is required; no fixtures created.");
const world = await buildWorld();
let exitCode = 1;
try {
  const users = Object.fromEntries(["primaryAdmin", "administrator", "teamLeader", "teamMember", "orgBMember"].map(key => [key,
    { userId: world[key].userId, email: world[key].email }]));
  const fixture = { orgAId: world.orgAId, orgBId: world.orgBId, teamId: world.orgATeamId, users };
  const fixtureFile = "output/module12/final-corrections/private/live-browser-fixture.json";
  writeFileSync(fixtureFile, JSON.stringify(fixture, null, 2)); // No sessions/passwords/tokens.
  const { error } = await admin.from("team_members").insert([
    { team_id: world.orgATeamId, user_id: world.teamLeader.userId, team_role: "member" },
    { team_id: world.orgATeamId, user_id: world.teamMember.userId, team_role: "member" },
  ]);
  if (error) throw new Error("Controlled team membership setup failed.");
  const qaSecret = randomBytes(32).toString("hex");
  const child = spawn(process.execPath, ["scripts/run-module12-browser.mjs", "--config=playwright.module12-live.config.ts", "--reporter=list,json", ...process.argv.slice(2)], {
    stdio: "inherit", env: { ...process.env, CALCOM_ORG_ID: world.orgAId, CALCOM_WEBHOOK_SECRET: qaSecret,
      MODULE12_LIVE_FIXTURE: fixtureFile, MODULE12_LIVE_WEBHOOK_SECRET: qaSecret,
      PLAYWRIGHT_JSON_OUTPUT_NAME: "output/module12/final-corrections/05-real-provider-browser.json" },
  });
  const [code] = await once(child, "exit");
  exitCode = code ?? 1;
} finally {
  await tearDownWorld();
  const { count, error } = await admin.from("organizations").select("id", { head: true, count: "exact" }).in("id", [world.orgAId, world.orgBId]);
  const cleanup = { checkedAt: new Date().toISOString(), scope: "Exact two fixture organizations created by this run", remaining: count, passed: !error && count === 0 };
  writeFileSync("output/module12/final-corrections/05-live-browser-cleanup.json", JSON.stringify(cleanup, null, 2) + "\n");
  if (!cleanup.passed) exitCode = 1;
}
process.exitCode = exitCode;
