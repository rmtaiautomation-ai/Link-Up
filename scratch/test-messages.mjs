import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

async function run() {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('kind', 'call_log')
    .order('created_at', { ascending: false })
    .limit(10);
  console.log('Error:', error);
  console.log('Data:', JSON.stringify(data, null, 2));
}

run();
