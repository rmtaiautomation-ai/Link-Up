import { config } from "dotenv";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
config({ path: ".env.local", quiet: true });
const names = ["SUPABASE_SECRET_KEY", "CALCOM_WEBHOOK_SECRET", "GOOGLE_DRIVE_PRIVATE_KEY", "JAAS_PRIVATE_KEY"];
const secrets = names.map((name) => ({ name, value: process.env[name] }));
if (!process.env.JAAS_PRIVATE_KEY && existsSync("keys/jaas_private.pk")) {
  secrets.push({ name: "JAAS_PRIVATE_KEY_FILE", value: readFileSync("keys/jaas_private.pk", "utf8").trim() });
}
const root = ".next/static";
if (!existsSync(root)) throw new Error("Production client build is required before the secret audit.");
const matches = [];
let filesChecked = 0;
function scan(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) scan(path);
    else if (/\.(js|json|map)$/.test(entry.name)) {
      filesChecked++;
      const text = readFileSync(path, "utf8");
      for (const secret of secrets.filter((item) => item.value?.length)) {
        if (text.includes(secret.value) || text.includes(secret.value.replace(/\\n/g, "\n"))) {
          matches.push({ credential: secret.name, file: relative(root, path) });
        }
      }
    }
  }
}
scan(root);
console.log(JSON.stringify({ date: "2026-10-12", scope: "Exact nonempty configured credential values in production client assets; no values recorded", filesChecked, configuredCredentialsChecked: secrets.filter((item) => item.value?.length).map((item) => item.name), matches, result: matches.length ? "FAIL" : "PASS" }, null, 2));
if (matches.length) process.exitCode = 1;
