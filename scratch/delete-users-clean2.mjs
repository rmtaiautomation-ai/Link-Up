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
      
      await supabase.from('message_reactions').delete().eq('user_id', id);
      await supabase.from('message_deliveries').delete().eq('user_id', id);
      await supabase.from('messages').delete().eq('sender_id', id);
      await supabase.from('conversation_participants').delete().eq('user_id', id);
      await supabase.from('team_members').delete().eq('user_id', id);
      await supabase.from('team_invitations').delete().eq('inviter_id', id);
      await supabase.from('team_invitations').delete().eq('invitee_email', profile.email);
      await supabase.from('notifications').delete().eq('user_id', id);
      await supabase.from('notifications').delete().eq('actor_id', id);
      
      // Audit log deletions
      await supabase.from('audit_log').delete().eq('actor_user_id', id);
      await supabase.from('audit_log').delete().eq('target_user_id', id);
      
      const { data, error: deleteError } = await supabase.from('profiles').delete().eq('id', id);
      if (deleteError) {
        console.error(`Error deleting profile ${profile.full_name}:`, deleteError);
      } else {
        console.log(`Successfully deleted profile ${profile.full_name}`);
        // Now delete from auth.users via admin API
        const { error: authErr } = await supabase.auth.admin.deleteUser(id);
        if (authErr) {
            console.error(`Failed to delete auth user for ${profile.full_name}:`, authErr);
        } else {
            console.log(`Successfully deleted auth user for ${profile.full_name}`);
        }
      }
    }
  }
}

main();
