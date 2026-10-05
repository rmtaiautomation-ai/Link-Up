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

async function check() {
  const orgId = '8ec2d578-6aa6-4b2f-8525-d8fa80703d6d';

  const { data: meetings, error } = await supabase
    .from("meetings")
    .select(`
      id, org_id, title, room_id, meeting_type, host_id, team_id, status,
      starts_at, ends_at, started_at, ended_at, duration_seconds, created_at, client_id, booking_uid, timezone, notes,
      client:clients ( name, company_name ),
      team:teams ( name )
    `)
    .eq("org_id", orgId)
    .eq("meeting_type", "client")
    .in("status", ["scheduled", "waiting", "in_progress"])
    .order("starts_at", { ascending: true });

  console.log('Query result count:', meetings?.length, error);
  console.log('All Client Meetings:');
  meetings?.forEach(m => {
    console.log({
      id: m.id,
      title: m.title,
      status: m.status,
      starts_at: m.starts_at,
      created_at: m.created_at,
      client: m.client
    });
  });
}

check();
