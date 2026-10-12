import { readFileSync, writeFileSync } from "node:fs";

const sources = [
  "supabase/migrations/20260928000100_module9_settings_and_invitations.sql",
  "supabase/migrations/20261012000100_module12_security_hardening.sql",
  "supabase/migrations/20261012000200_module12_database_mfa.sql",
  "supabase/migrations/20261012000300_module12_meeting_insert_returning.sql",
  "supabase/migrations/20261012000400_module12_remove_mfa.sql",
];
const header = "-- Module 12 rollout: use only after the schema audit confirms the three Module 9 tables are absent.\n-- Do not reapply the complete database schema to an existing project.\n-- This transaction installs Module 9 and immediately removes its unsafe anonymous invitation policy.\n-- Then rerun module12-schema-audit.mjs and tests/policy/module12-database.test.ts.\n";
writeFileSync("output/module12/APPLY_MODULE12_FIXES.sql", header + "begin;\n\n" + sources.map((file) => `-- SOURCE: ${file}\n${readFileSync(file, "utf8")}`).join("\n\n") + "\ncommit;\n", "utf8");
console.log("Generated output/module12/APPLY_MODULE12_FIXES.sql (not applied).");
