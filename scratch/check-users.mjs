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
  const userIds = [
    '6ef5c000-c931-497a-9a41-ca81cba6855a',
    '676ce2df-15c2-4b5f-9c38-85fc557a3e4c',
    '5e2f710b-572c-48b6-bd73-65ceeebfefb6'
  ];

  const { data: profiles } = await supabase.from('profiles').select('id, full_name, email').in('id', userIds);
  console.log('Notified Profiles:', profiles);

  const { data: memberships } = await supabase.from('org_members').select('user_id, org_id, role, removed_at').in('user_id', userIds);
  console.log('Memberships:', memberships);
}

check();
