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

async function checkEnum() {
  const { data, error } = await supabase.from('notifications').insert({
    org_id: '8ec2d578-6aa6-4b2f-8525-d8fa80703d6d',
    user_id: '5e2f710b-572c-48b6-bd73-65ceeebfefb6',
    kind: 'client_booking',
    title: 'test',
    body: 'test'
  }).select();
  console.log('Insert notification result:', { data, error });
}

checkEnum();
