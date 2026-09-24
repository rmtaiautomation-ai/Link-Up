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
      const id = profile.id;
      console.log(`Found ${profile.full_name}. Deleting dependent records for ${id}...`);
      
      // 1. Delete message reactions
      await supabase.from('message_reactions').delete().eq('user_id', id);
      
      // 2. Delete message deliveries
      await supabase.from('message_deliveries').delete().eq('user_id', id);
      
      // 3. Delete their messages
      await supabase.from('messages').delete().eq('sender_id', id);
      
      // 4. Delete their conversation participants
      await supabase.from('conversation_participants').delete().eq('user_id', id);
      
      // 5. Delete their team members
      await supabase.from('team_members').delete().eq('user_id', id);
      
      // 6. Delete notifications
      await supabase.from('notifications').delete().eq('user_id', id);
      await supabase.from('notifications').delete().eq('actor_id', id);
      
      // Now try to delete the user
      const { data, error: deleteError } = await supabase.auth.admin.deleteUser(id);
      if (deleteError) {
        console.error(`Error deleting ${profile.full_name}:`, deleteError);
      } else {
        console.log(`Successfully deleted ${profile.full_name} from the system.`);
      }
    }
  }
}

main();
