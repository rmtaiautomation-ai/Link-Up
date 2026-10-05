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

async function run() {
  const { data: meetings } = await supabase
    .from('meetings')
    .select('id, org_id, title, status, created_at, starts_at, booking_uid, team_id, meeting_type')
    .order('created_at', { ascending: false })
    .limit(4);
  console.log('=== LATEST 4 MEETINGS ===');
  console.log(meetings);

  const { data: orgs } = await supabase.from('organizations').select('id, name');
  console.log('=== ORGANIZATIONS ===');
  console.log(orgs);
}

run();
