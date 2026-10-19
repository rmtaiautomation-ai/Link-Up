import { NextResponse } from "next/server";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { readCompanyAnswer } from "@/lib/calcom/company";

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
    const eventAt = typeof event.createdAt === "string" && Number.isFinite(Date.parse(event.createdAt)) ? new Date(event.createdAt).toISOString() : null;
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

      const answer = readCompanyAnswer(payload.responses);
      if (!answer.ok || (answer.company && !eventAt)) {
        return NextResponse.json({ error: !answer.ok ? answer.error : "Company changes require a valid event createdAt" }, { status: 400 });
      }
      const extractedCompany = answer.company;
      const syncCompany = async () => !extractedCompany ? null : (await supabase.rpc("sync_calcom_booking_company", {
        p_org_id: orgId, p_booking_uid: bookingUid, p_company: extractedCompany, p_event_at: eventAt,
      })).error;
      // Check if meeting already exists (Idempotency)
      const { data: existingMeeting, error: existingMeetingError } = await supabase
        .from("meetings")
        .select("id, company_sync_pending")
        .eq("org_id", orgId)
        .eq("booking_uid", bookingUid)
        .maybeSingle();
      if (existingMeetingError) return NextResponse.json({ error: "Failed to find booking" }, { status: 500 });
      
      if (existingMeeting) {
        if (existingMeeting.company_sync_pending) {
          if (!extractedCompany) return NextResponse.json({ error: "Retry the original company-bearing booking event" }, { status: 409 });
          if (await syncCompany()) return NextResponse.json({ error: "Failed to synchronize company; retry delivery" }, { status: 500 });
        }
        return NextResponse.json({ success: true, message: "Duplicate booking ignored" });
      }
      const { data: superseded, error: aliasError } = await supabase.from("calcom_booking_aliases")
        .select("meeting_id").eq("org_id", orgId).eq("booking_uid", bookingUid).maybeSingle();
      if (aliasError) return NextResponse.json({ error: "Failed to verify booking identity" }, { status: 500 });
      if (superseded) return NextResponse.json({ success: true, message: "Superseded booking ignored" });

      // 1. Find or create client
      let clientId: string;
      const attendeeEmail = (attendee.email || "").trim().toLowerCase();
      const { data: existingClient, error: existingClientError } = await supabase
        .from("clients")
        .select("id")
        .eq("org_id", orgId)
        .ilike("email", attendeeEmail)
        .maybeSingle();
      if (existingClientError) return NextResponse.json({ error: "Failed to find client" }, { status: 500 });

      if (existingClient) {
        clientId = existingClient.id;
        await supabase
          .from("clients")
          .update({
            name: attendee.name || undefined,
            // Company ordering is handled after the booking link exists.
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
            company_name: null,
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
          company_sync_pending: Boolean(extractedCompany),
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
      
      if (await syncCompany()) return NextResponse.json({ error: "Failed to synchronize company; retry delivery" }, { status: 500 });

      return NextResponse.json({ success: true, meetingId: meeting.id });

    } else if (triggerEvent === "BOOKING_RESCHEDULED" || triggerEvent === "BOOKING_CANCELLED") {
      const bookingUid = payload.uid;
      const previousUid = payload.rescheduleUid ?? bookingUid;
      const reschedule = triggerEvent === "BOOKING_RESCHEDULED";
      if (typeof bookingUid !== "string" || !bookingUid.trim() || typeof previousUid !== "string" || !previousUid.trim() ||
          (reschedule && (typeof payload.startTime !== "string" || typeof payload.endTime !== "string" ||
          !Number.isFinite(Date.parse(payload.startTime)) || !Number.isFinite(Date.parse(payload.endTime)) ||
          Date.parse(payload.endTime) <= Date.parse(payload.startTime)))) {
        return NextResponse.json({ error: "Invalid reschedule or cancellation payload" }, { status: 400 });
      }
      if (event.createdAt != null && !eventAt) return NextResponse.json({ error: "Invalid event timestamp" }, { status: 400 });
      const answer = reschedule ? readCompanyAnswer(payload.responses) : { ok: true as const, company: null };
      if (!answer.ok || (answer.company && !eventAt)) {
        return NextResponse.json({ error: !answer.ok ? answer.error : "Company changes require a valid event createdAt" }, { status: 400 });
      }
      const timezone = reschedule ? payload.attendees?.[0]?.timeZone : null;
      if (timezone != null) {
        try { if (typeof timezone !== "string") throw new Error(); new Intl.DateTimeFormat("en", { timeZone: timezone }); }
        catch { return NextResponse.json({ error: "Invalid booking timezone" }, { status: 400 }); }
      }
      const { data, error } = await supabase.rpc("apply_calcom_booking_change", {
        p_org_id: orgId, p_event: triggerEvent, p_booking_uid: bookingUid, p_previous_uid: previousUid,
        p_starts_at: reschedule ? payload.startTime : null, p_ends_at: reschedule ? payload.endTime : null,
        p_company: answer.company, p_event_at: eventAt, p_timezone: timezone ?? null,
      });
      if (error) {
        const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 :
          ["40001", "23505"].includes(error.code ?? "") ? 409 : 500;
        return NextResponse.json({ error: status === 404 ? "Meeting or linked client not found" : status === 409
          ? "Booking event conflicts with current state; inspect or retry delivery" : "Failed to apply booking event" }, { status });
      }
      if (!data) return NextResponse.json({ error: "Booking update was not confirmed" }, { status: 500 });
      return NextResponse.json({ success: true, ...data });
    }

    return NextResponse.json({ success: true, message: "Unhandled event type" });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
