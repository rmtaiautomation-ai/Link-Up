// Assemble the two existing candidate migrations for review, never execution.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const root = "output/module12/final-corrections/";
const sources = ["20261019000100_meeting_activity_lifecycle.sql", "20261019000200_calcom_company_sync.sql"];
const parts = [];
const files = sources.map(name => {
  const path = "supabase/migrations/" + name;
  const bytes = readFileSync(path);
  const sql = bytes.toString("utf8");
  if ((sql.match(/^begin;\s*$/gim) ?? []).length !== 1 || (sql.match(/^commit;\s*$/gim) ?? []).length !== 1) throw new Error("Unexpected migration transaction structure");
  const bounded = sql.replace(/^begin;\s*$/im, "begin;\nset local lock_timeout='5s';\nset local statement_timeout='30s';");
  parts.push(`-- SOURCE: ${path}\n${bounded}`);
  return { path, sha256: createHash("sha256").update(bytes).digest("hex") };
});
const header = `-- REVIEW ONLY: Module 12 meeting lifecycle + company synchronization.
-- TARGET: existing Robots Helper Supabase project zcrzuztsmlfcdkqvlbow.
-- Do not run until the coordinated schema rollout is explicitly authorized.
-- These are TWO transactions. If the second fails, the first may already be committed.
-- Stop new meeting/booking activity during the approved window. Do not disable webhooks and lose events.
-- Retain private/TARGETED_RECOVERY_REVIEW_ONLY.sql and the captured schema snapshot.
-- Owner accepts loss of disposable testing data; no reset or bulk deletion is planned.
-- Authentication, credentials, configuration, MFA decision and five-hour email delay are unchanged.
-- This file applies database changes only; matching application verification/release is separate.
-- Do not claim that generating this file applies any changes.
\n`;
const destination = root + "private/APPLY_PHASE3_PHASE4_REVIEW_ONLY.sql";
const contents = header + parts.join("\n\n-- END OF FIRST TRANSACTION; SECOND STARTS BELOW.\n\n") + "\n";
writeFileSync(destination, contents);
const manifest = { preparedAt: new Date().toISOString(), status: "PREPARED_NOT_APPLIED", projectRef: "zcrzuztsmlfcdkqvlbow", destination,
  transactionCount: 2, lockTimeoutSeconds: 5, statementTimeoutSeconds: 30, migrations: files,
  sha256: createHash("sha256").update(contents).digest("hex"), productionChanged: false };
writeFileSync(root + "05-forward-review-manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest, null, 2));
