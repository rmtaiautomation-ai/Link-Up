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

async function simulate() {
  const orgId = '8ec2d578-6aa6-4b2f-8525-d8fa80703d6d';

  const { data: clientMeetings } = await supabase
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

  const now = new Date().getTime();
  let filtered = [...clientMeetings];

  // Improved logic:
  filtered.sort((a, b) => {
    const timeA = a.starts_at ? new Date(a.starts_at).getTime() : new Date(a.created_at).getTime();
    const timeB = b.starts_at ? new Date(b.starts_at).getTime() : new Date(b.created_at).getTime();

    const isStaleA = now - timeA > 2 * 60 * 60 * 1000;
    const isStaleB = now - timeB > 2 * 60 * 60 * 1000;

    const isLiveWaitingA = a.status === "waiting" && !isStaleA;
    const isLiveWaitingB = b.status === "waiting" && !isStaleB;

    if (isLiveWaitingA && !isLiveWaitingB) return -1;
    if (isLiveWaitingB && !isLiveWaitingA) return 1;

    return timeB - timeA; // "desc" (Latest)
  });

  console.log('=== PAGE 1 (Items 0 to 4) under improved logic ===');
  filtered.slice(0, 4).forEach((m, i) => {
    console.log(`${i + 1}. [${m.status}] ${m.title} | starts: ${m.starts_at} | created: ${m.created_at}`);
  });

  console.log('=== PAGE 2 (Items 4 to 8) under current logic ===');
  filtered.slice(4, 8).forEach((m, i) => {
    console.log(`${i + 5}. [${m.status}] ${m.title} | starts: ${m.starts_at} | created: ${m.created_at}`);
  });
}

simulate();
