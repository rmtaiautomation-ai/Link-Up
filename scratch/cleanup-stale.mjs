import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const envContent = fs.readFileSync('.env.local', 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const trimmed = line.trim();
  if (trimmed && !trimmed.startsWith('#')) {
    const idx = trimmed.indexOf('=');
    if (idx !== -1) env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
  }
});
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY);

async function cleanupStaleWaiting() {
  const orgId = '8ec2d578-6aa6-4b2f-8525-d8fa80703d6d';
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(); // Older than 24h ago

  // Update stale waiting meetings that started before yesterday to 'ended'
  const { data, error } = await supabase
    .from("meetings")
    .update({ status: "ended" })
    .eq("org_id", orgId)
    .eq("status", "waiting")
    .lt("starts_at", cutoff)
    .select("id, title, starts_at");

  console.log("Cleaned up stale waiting meetings:", data, error);
}

cleanupStaleWaiting();
