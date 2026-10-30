import { NextResponse } from "next/server";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { readCompanyAnswer,readCompanyIdentifiers } from "@/lib/calcom/company";
import { DailyBookingError, provisionDailyBookingPoc, reconcileDailyBooking } from "@/lib/daily/booking-poc";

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
    const companyDetailsEnabled=process.env.BASEROW_CRM_ENABLED==="true"&&process.env.BASEROW_ORG_ID===orgId;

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
      // Resolve the configured team, then create/link the client and meeting in
      // one database transaction. Separate HTTP reads/inserts raced in live delivery.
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

      const roomId = `rh-${randomUUID().replace(/-/g, "")}`;
      const extractedNotes = payload.responses?.notes || payload.description || "";
      const { data: created, error: createError } = await supabase.rpc(companyDetailsEnabled?"create_calcom_booking_with_company_details":"create_calcom_booking", {
        p_org_id: orgId, p_booking_uid: bookingUid,
        p_attendee_email: typeof attendee.email === "string" ? attendee.email : null,
        p_attendee_name: typeof attendee.name === "string" ? attendee.name : null,
        p_company: extractedCompany, p_event_at: eventAt,
        p_title: payload.title || "Client Meeting", p_starts_at: payload.startTime ?? null, p_ends_at: payload.endTime ?? null,
        p_timezone: attendee.timeZone || "UTC", p_notes: extractedNotes, p_team_id: teamId, p_room_id: roomId,
        ...(companyDetailsEnabled?{p_details:readCompanyIdentifiers(payload.responses)}:{}),
      });
      if (createError || !created) {
        return NextResponse.json({ error: "Failed to create booking; retry delivery" },
          { status: ["PT409", "40001", "23505"].includes(createError?.code ?? "") ? 409 : 500 });
      }
      if (created.outcome === "superseded") return NextResponse.json({ success: true, message: "Superseded booking ignored" });
      const meeting = { id: created.meetingId as string };

      // Provisioning happens after the atomic booking commits. A provider failure
      // requests redelivery; the duplicate path must retry Daily without re-creating
      // the client/appointment or sending another booking notification.
      const finishBooking = async () => {
        try {
          const dailyRoom = await provisionDailyBookingPoc(supabase, orgId, meeting.id, bookingUid);
          return NextResponse.json({ success: true, meetingId: meeting.id,
            ...(created.outcome === "duplicate" ? { message: "Duplicate booking ignored" } : {}),
            ...(dailyRoom ? { dailyRoom } : {}) });
        } catch (error) {
          if (!(error instanceof DailyBookingError)) throw error;
          return NextResponse.json({ error: error.message, code: error.code, bookingSaved: true, meetingId: meeting.id }, { status: 503 });
        }
      };
      if (created.outcome === "duplicate") return await finishBooking();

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
      
      return await finishBooking();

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
      const { data, error } = await supabase.rpc(companyDetailsEnabled?"apply_calcom_booking_change_with_company_details":"apply_calcom_booking_change", {
        p_org_id: orgId, p_event: triggerEvent, p_booking_uid: bookingUid, p_previous_uid: previousUid,
        p_starts_at: reschedule ? payload.startTime : null, p_ends_at: reschedule ? payload.endTime : null,
        p_company: answer.company, p_event_at: eventAt, p_timezone: timezone ?? null,
        ...(companyDetailsEnabled?{p_details:reschedule?readCompanyIdentifiers(payload.responses):{}}:{}),
      });
      if (error) {
        const status = error.code === "P0002" ? 404 : error.code === "22023" ? 400 :
          ["PT409", "40001", "23505"].includes(error.code ?? "") ? 409 : 500;
        return NextResponse.json({ error: status === 404 ? "Meeting or linked client not found" : status === 409
          ? "Booking event conflicts with current state; inspect or retry delivery" : "Failed to apply booking event" }, { status });
      }
      if (!data) return NextResponse.json({ error: "Booking update was not confirmed" }, { status: 500 });
      try {
        const dailyRoom = await reconcileDailyBooking(supabase, orgId, data.meetingId);
        return NextResponse.json({ success: true, ...data, ...(dailyRoom ? { dailyRoom } : {}) });
      } catch (failure) {
        if (!(failure instanceof DailyBookingError)) throw failure;
        return NextResponse.json({ error: failure.message, code: failure.code, bookingSaved: true, meetingId: data.meetingId }, { status: 503 });
      }
    }

    return NextResponse.json({ success: true, message: "Unhandled event type" });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
