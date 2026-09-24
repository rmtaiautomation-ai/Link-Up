import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function updateName(email, newName) {
  console.log(`Updating ${email} to "${newName}"...`);
  
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: newName })
    .eq('email', email)
    .select();

  if (error) {
    console.error(`Error updating ${email}:`, error.message);
  } else if (data && data.length > 0) {
    console.log(`Successfully updated ${email}. Profile is now:`, data[0]);
  } else {
    console.log(`No user found with email ${email}`);
  }
}

async function main() {
  await updateName('robotshelper@gmail.com', 'Horace White');
  await updateName('ivankent200417@gmail.com', 'Ivan Kent');
}

main();
