import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

async function run() {
  // Get any user who has a conversation
  const { data: participants } = await supabase
    .from('conversation_participants')
    .select('user_id')
    .limit(1);
    
  if (!participants || participants.length === 0) {
    console.log("No participants found.");
    return;
  }
  
  const userId = participants[0].user_id;
  console.log("Testing for user:", userId);

  const { data: participantRows } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", userId);

  const conversationIds = (participantRows ?? []).map((r) => r.conversation_id);
  console.log("Conversation IDs:", conversationIds);

  const [{ data: conversations, error: err1 }, { data: messages, error: err2 }] = await Promise.all([
    supabase
      .from("conversations")
      .select("id, title, last_message_at")
      .in("id", conversationIds)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(4),
    supabase
      .from("messages")
      .select("conversation_id, body, created_at, sender:profiles(full_name, email)")
      .in("conversation_id", conversationIds)
      .order("created_at", { ascending: false }),
  ]);

  console.log("Conversations error:", err1);
  console.log("Conversations count:", conversations?.length);
  console.log("Messages error:", err2);
  console.log("Messages count:", messages?.length);
  
  if (messages && messages.length > 0) {
    console.log("First message:", messages[0]);
  }
}

run();
