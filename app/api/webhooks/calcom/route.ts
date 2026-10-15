import { NextResponse } from "next/server";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-cal-signature-256");

    const env = serverEnv();
    const secret = env.CALCOM_WEBHOOK_SECRET;

    if (!secret) {
      return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
    }
    if (signature) {
      const expectedSignature = createHmac("sha256", secret)
        .update(rawBody)
        .digest("hex");
      
      if (!/^[a-f\d]{64}$/i.test(signature) || !timingSafeEqual(
        Buffer.from(signature, "hex"), Buffer.from(expectedSignature, "hex"),
      )) {
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
      }
    } else {
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    if (!event || typeof event !== "object" || Array.isArray(event)) {
      return NextResponse.json({ error: "Invalid payload format" }, { status: 400 });
    }
    const { triggerEvent, payload } = event;
    if (triggerEvent === "PING") {
      return NextResponse.json({ success: true, message: "Ping received" });
    }

    if (!triggerEvent || !payload || !payload.uid) {
      return NextResponse.json({ error: "Invalid payload format" }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Bind this signed integration to its configured organization. Single-organization
    // deployments remain supported; ambiguous multi-organization routing fails closed.
    let orgQuery: any = supabase.from("organizations").select("id");
    if (env.CALCOM_ORG_ID) {
      orgQuery = orgQuery.eq("id", env.CALCOM_ORG_ID);
    } else if (typeof orgQuery.not === "function") {
      orgQuery = orgQuery.not("slug", "like", "zz-%").not("slug", "like", "rh-test-%");
    }
    const { data: orgs, error: orgsError } = await orgQuery.limit(2);

    if (orgsError || !orgs || orgs.length === 0) {
      return NextResponse.json({ error: "Organization not found" }, { status: 500 });
    }
    if (orgs.length !== 1) {
      return NextResponse.json({ error: "Webhook organization routing is not configured" }, { status: 503 });
    }
    const orgId = orgs[0]!.id;

    if (triggerEvent === "BOOKING_CREATED") {
      const bookingUid = payload.uid;
      const attendee = payload.attendees?.[0];
      if (!attendee) {
         return NextResponse.json({ error: "No attendee found" }, { status: 400 });
      }

      // Check if meeting already exists (Idempotency)
      const { data: existingMeeting } = await supabase
        .from("meetings")
        .select("id")
        .eq("org_id", orgId)
        .eq("booking_uid", bookingUid)
        .single();
      
      if (existingMeeting) {
        return NextResponse.json({ success: true, message: "Duplicate booking ignored" });
      }

function extractResponseValue(resp: unknown): string | null {
  if (!resp) return null;
  if (typeof resp === "string") return resp.trim() || null;
  if (typeof resp === "object") {
    const obj = resp as Record<string, unknown>;
    if (typeof obj.value === "string") return obj.value.trim() || null;
    if (typeof obj.response === "string") return obj.response.trim() || null;
  }
  return null;
}

function extractCompany(responses: unknown): string | null {
  if (!responses || typeof responses !== "object") return null;

  const respDict = responses as Record<string, unknown>;
  const directKeys = ["company", "company_name", "companyName", "Company", "Company Name", "company-name", "company_name_or_organization"];
  for (const k of directKeys) {
    if (k in respDict) {
      const val = extractResponseValue(respDict[k]);
      if (val) return val;
    }
  }

  for (const [key, item] of Object.entries(respDict)) {
    const label = (typeof item === "object" && item && "label" in item ? String((item as Record<string, unknown>).label) : key).toLowerCase();
    if (label.includes("company")) {
      const val = extractResponseValue(item);
      if (val) return val;
    }
  }

  return null;
}

      const extractedCompany = extractCompany(payload.responses);

      // 1. Find or create client
      let clientId: string;
      const attendeeEmail = (attendee.email || "").trim().toLowerCase();
      const { data: existingClient } = await supabase
        .from("clients")
        .select("id")
        .eq("org_id", orgId)
        .ilike("email", attendeeEmail)
        .single();

      if (existingClient) {
        clientId = existingClient.id;
        await supabase
          .from("clients")
          .update({
            name: attendee.name || undefined,
            company_name: extractedCompany || undefined,
            email: attendeeEmail || undefined,
            last_activity_at: new Date().toISOString(),
          })
          .eq("id", existingClient.id);
      } else {
        const { data: newClient, error: clientError } = await supabase
          .from("clients")
          .insert({
            org_id: orgId,
            name: attendee.name || "Unknown",
            email: attendeeEmail,
            company_name: extractedCompany || null,
          })
          .select("id")
          .single();
        
        if (clientError || !newClient) {
          console.error("Error creating client:", clientError);
          return NextResponse.json({ error: "Failed to create client" }, { status: 500 });
        }
        clientId = newClient.id;
      }

      // 2. Resolve Team Assignment
      let teamId: string | null = null;
      if (payload.type) {
        const { data: mapping } = await supabase
          .from("booking_type_mappings")
          .select("team_id")
          .eq("org_id", orgId)
          .eq("booking_type", payload.type)
          .single();
        
        if (mapping) {
          teamId = mapping.team_id;
        }
      }

      // 3. Create Meeting
      const roomId = `rh-${randomUUID().replace(/-/g, "")}`;
      const extractedNotes = payload.responses?.notes || payload.description || "";

      const { data: meeting, error: meetingError } = await supabase
        .from("meetings")
        .insert({
          org_id: orgId,
          title: payload.title || "Client Meeting",
          client_id: clientId,
          booking_uid: bookingUid,
          meeting_type: "client",
          status: "scheduled",
          starts_at: payload.startTime,
          ends_at: payload.endTime,
          timezone: attendee.timeZone || "UTC",
          notes: extractedNotes,
          room_id: roomId,
          team_id: teamId,
        })
        .select("id")
        .single();

      if (meetingError) {
        console.error("Error creating meeting:", meetingError);
        return NextResponse.json({ error: "Failed to create meeting" }, { status: 500 });
      }

      // 4. Fire Notifications
      // Find Primary Admin
      const { data: adminMembers } = await supabase
        .from("org_members")
        .select("user_id")
        .eq("org_id", orgId)
        .in("role", ["primary_admin", "administrator"])
        .is("removed_at", null);

      const usersToNotify = new Set<string>();
      if (adminMembers) {
        for (const m of adminMembers) {
          usersToNotify.add(m.user_id);
        }
      }

      // Find Team Members if team is assigned
      if (teamId) {
        const { data: teamMembers } = await supabase
          .from("team_members")
          .select("user_id")
          .eq("team_id", teamId)
          .is("removed_at", null);
        if (teamMembers) {
          for (const m of teamMembers) {
            usersToNotify.add(m.user_id);
          }
        }
      }

      const notifications = Array.from(usersToNotify).map((userId) => ({
        org_id: orgId,
        user_id: userId,
        kind: "client_booking",
        title: "New client booking",
        body: `${attendee.name} — ${extractedCompany || "No Company"} — ${payload.type} — ${new Date(payload.startTime).toLocaleTimeString()}`,
        related_type: "meeting",
        related_id: meeting.id,
      }));

      if (notifications.length > 0) {
        await supabase.from("notifications").insert(notifications);
      }
      
      return NextResponse.json({ success: true, meetingId: meeting.id });

    } else if (triggerEvent === "BOOKING_RESCHEDULED") {
      const bookingUid = payload.uid;
      const previousUid = payload.rescheduleUid ?? bookingUid;
      if (typeof bookingUid !== "string" || !bookingUid.trim() ||
          typeof previousUid !== "string" || !previousUid.trim() ||
          typeof payload.startTime !== "string" || typeof payload.endTime !== "string" ||
          !Number.isFinite(Date.parse(payload.startTime)) || !Number.isFinite(Date.parse(payload.endTime)) ||
          Date.parse(payload.endTime) <= Date.parse(payload.startTime)) {
        return NextResponse.json({ error: "Invalid reschedule payload" }, { status: 400 });
      }
      // Cal.com issues a new uid on reschedule; rescheduleUid identifies the
      // existing meeting. Fall back to the new uid for a repeated delivery.
      const findMeeting = (uid: string) => supabase
        .from("meetings")
        .select("id, booking_uid, starts_at, ends_at")
        .eq("org_id", orgId)
        .eq("booking_uid", uid)
        .maybeSingle();
      let lookup = await findMeeting(previousUid);
      if (!lookup.error && !lookup.data && previousUid !== bookingUid) lookup = await findMeeting(bookingUid);
      if (lookup.error) {
        return NextResponse.json({ error: "Failed to find meeting" }, { status: 500 });
      }
      const meeting = lookup.data;
      if (!meeting) {
        return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
      }
      if (meeting.booking_uid === bookingUid &&
          Date.parse(meeting.starts_at) === Date.parse(payload.startTime) &&
          Date.parse(meeting.ends_at) === Date.parse(payload.endTime)) {
        return NextResponse.json({ success: true, message: "Duplicate reschedule ignored" });
      }

      const { data: saved, error } = await supabase
        .from("meetings")
        .update({
          booking_uid: bookingUid,
          starts_at: payload.startTime,
          ends_at: payload.endTime,
          status: "scheduled", // Reset status if it was cancelled
          ended_at: null,
          cancelled_at: null,
          started_at: null,
          duration_seconds: null,
        })
        .eq("id", meeting.id)
        .eq("org_id", orgId)
        .eq("booking_uid", meeting.booking_uid)
        .select("id")
        .maybeSingle();
      
      if (error) {
        return NextResponse.json({ error: "Failed to update meeting" }, { status: 500 });
      }
      if (!saved) {
        return NextResponse.json({ error: "Meeting changed during reschedule; retry delivery" }, { status: 409 });
      }
      
      return NextResponse.json({ success: true });

    } else if (triggerEvent === "BOOKING_CANCELLED") {
      const bookingUid = payload.uid;
      
      const { data: saved, error } = await supabase
        .from("meetings")
        .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
        .eq("org_id", orgId)
        .eq("booking_uid", bookingUid)
        .select("id")
        .maybeSingle();
      
      if (error) {
        return NextResponse.json({ error: "Failed to cancel meeting" }, { status: 500 });
      }
      if (!saved) {
        return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
      }

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: true, message: "Unhandled event type" });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
