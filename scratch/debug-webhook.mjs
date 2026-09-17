import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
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

async function simulateWebhook() {
  const payload = {
    uid: 'test-booking-' + Date.now(),
    title: 'Automated Test Booking',
    startTime: new Date(Date.now() + 3600000).toISOString(),
    endTime: new Date(Date.now() + 7200000).toISOString(),
    type: 'Discovery Call',
    attendees: [
      {
        name: 'Rommel Test Client',
        email: 'rommeltima07@gmail.com',
        timeZone: 'Asia/Manila'
      }
    ],
    responses: {
      company: 'Robots Helper Team'
    }
  };

  try {
    const { data: orgs, error: orgsError } = await supabase
      .from("organizations")
      .select("id")
      .limit(1);

    console.log('Orgs:', orgs, orgsError);
    if (!orgs || orgs.length === 0) return;
    const orgId = orgs[0].id;

    const attendee = payload.attendees[0];

    // 1. Client
    const { data: newClient, error: clientError } = await supabase
      .from("clients")
      .insert({
        org_id: orgId,
        name: attendee.name || "Unknown",
        email: attendee.email,
        company_name: payload.responses?.company || null,
      })
      .select("id")
      .single();
    
    console.log('Client result:', newClient, clientError);
    if (clientError) return;

    // 2. Team mapping
    const { data: mapping, error: mapErr } = await supabase
      .from("booking_type_mappings")
      .select("team_id")
      .eq("org_id", orgId)
      .eq("booking_type", payload.type)
      .single();
    console.log('Mapping result:', mapping, mapErr);

    // 3. Meeting
    const roomId = "rh-" + crypto.randomBytes(16).toString("hex");
    const { data: meeting, error: meetingError } = await supabase
      .from("meetings")
      .insert({
        org_id: orgId,
        title: payload.title || "Client Meeting",
        client_id: newClient.id,
        booking_uid: payload.uid,
        meeting_type: "client",
        status: "scheduled",
        starts_at: payload.startTime,
        ends_at: payload.endTime,
        timezone: attendee.timeZone || "UTC",
        notes: "",
        room_id: roomId,
        team_id: null,
      })
      .select("id")
      .single();

    console.log('Meeting result:', meeting, meetingError);
    if (meetingError) return;

    // 4. Notifications
    const usersToNotify = new Set();
    const { data: admins, error: adminErr } = await supabase
      .from("org_members")
      .select("user_id")
      .eq("org_id", orgId)
      .in("role", ["primary_admin", "administrator"])
      .is("removed_at", null);

    console.log('Admins:', admins, adminErr);
    if (admins) {
      for (const a of admins) {
        usersToNotify.add(a.user_id);
      }
    }

    const notifications = Array.from(usersToNotify).map((userId) => ({
      org_id: orgId,
      user_id: userId,
      kind: "client_booking",
      title: "New client booking",
      body: `${attendee.name} — ${payload.responses?.company || "No Company"} — ${payload.type}`,
      related_type: "meeting",
      related_id: meeting.id,
    }));

    console.log('Inserting notifications:', notifications);
    const { data: nData, error: nError } = await supabase.from("notifications").insert(notifications);
    console.log('Notif result:', nData, nError);

  } catch (e) {
    console.error('Crash in simulateWebhook:', e);
  }
}

simulateWebhook();
