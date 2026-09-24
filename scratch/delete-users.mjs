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

async function main() {
  const namesToDelete = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper'];
  
  for (const name of namesToDelete) {
    console.log(`\nLooking for ${name}...`);
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('id, full_name, email')
      .ilike('full_name', name);
      
    if (error) {
      console.error(`Error finding ${name}:`, error.message);
      continue;
    }
    
    if (!profiles || profiles.length === 0) {
      console.log(`No user found with name ${name}`);
      continue;
    }
    
    for (const profile of profiles) {
      console.log(`Found ${profile.full_name} (${profile.email}, ID: ${profile.id}). Deleting...`);
      const { data, error: deleteError } = await supabase.auth.admin.deleteUser(profile.id);
      if (deleteError) {
        console.error(`Error deleting ${profile.full_name}:`, deleteError.message);
      } else {
        console.log(`Successfully deleted ${profile.full_name} from the system.`);
      }
    }
  }
}

main();
