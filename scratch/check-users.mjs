import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const envContent = fs.readFileSync('.env.local', 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const trimmed = line.trim();
  if (trimmed && !trimmed.startsWith('#')) {
    const idx = trimmed.indexOf('=');
    if (idx !== -1) {
      env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
});

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY);

async function checkUsers() {
  const { data: members } = await supabase
    .from('org_members')
    .select('user_id, role, profile:profiles(email, full_name)');
  console.log('Org Members:', JSON.stringify(members, null, 2));

  const { data: teams } = await supabase
    .from('team_members')
    .select('team_id, user_id, team:teams(name)');
  console.log('Team Members:', JSON.stringify(teams, null, 2));
}

checkUsers();
