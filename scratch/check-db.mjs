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

async function run() {
  console.log('--- RECENT CLIENTS ---');
  const { data: clients, error: cErr } = await supabase.from('clients').select('*').order('created_at', { ascending: false }).limit(5);
  console.log(clients, cErr);

  console.log('--- RECENT MEETINGS ---');
  const { data: meetings, error: mErr } = await supabase.from('meetings').select('*').order('created_at', { ascending: false }).limit(5);
  console.log(meetings, mErr);

  console.log('--- RECENT NOTIFICATIONS ---');
  const { data: notifs, error: nErr } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(5);
  console.log(notifs, nErr);
}

run();
