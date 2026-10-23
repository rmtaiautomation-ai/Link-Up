import { readFileSync } from "node:fs";
import { createCalcomTestDb } from "./calcom-sql-fixture";

export async function createDailyTestDb(audioTokens = false) {
  const db = await createCalcomTestDb();
  const access = readFileSync("supabase/migrations/20261012000100_module12_security_hardening.sql", "utf8");
  await db.exec(access.slice(0, access.indexOf("revoke all on function public.can_access_meeting")));
  await db.exec("grant execute on function public.can_access_meeting(uuid),public.can_manage_meeting(uuid) to authenticated");
  await db.exec(readFileSync("supabase/migrations/20261022000200_daily_shared_backend.sql", "utf8"));
  if (audioTokens) await db.exec(readFileSync("supabase/migrations/20261022000300_daily_audio_tokens.sql", "utf8"));
  return db;
}
