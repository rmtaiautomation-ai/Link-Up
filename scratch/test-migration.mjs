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

async function testSql() {
  const sql = fs.readFileSync('supabase/migrations/20260918000100_module7_clients_and_bookings.sql', 'utf8');
  // Try rpc('exec_sql', { sql }) if exists
  const { data, error } = await supabase.rpc('exec_sql', { sql });
  console.log('rpc exec_sql:', { data, error });
}

testSql();
