import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("Missing Supabase credentials in .env.local");

const admin = createClient(url, secret, { auth: { persistSession: false } });

const { data: org, error: orgError } = await admin
  .from("organizations")
  .select("id, name, slug")
  .eq("slug", "robots-helper")
  .single();
if (orgError || !org) throw new Error(`Organization lookup failed: ${orgError?.message}`);

const { data: members, error: memberError } = await admin
  .from("org_members")
  .select(
    "id, user_id, role, status, removed_at, profiles(full_name, email), member_permissions(permission_key, granted, granted_at)",
  )
  .eq("org_id", org.id)
  .is("removed_at", null)
  .order("role");
if (memberError) throw new Error(`Membership lookup failed: ${memberError.message}`);

const { data: configRow, error: configError } = await admin
  .from("app_config")
  .select("value")
  .eq("key", "primary_admin_email")
  .single();
if (configError) throw new Error(`Primary Admin config lookup failed: ${configError.message}`);

console.log(
  JSON.stringify(
    {
      organization: org.name,
      configuredPrimaryAdminEmail: configRow.value,
      activePrimaryAdminCount: (members ?? []).filter(
        (member) => member.role === "primary_admin" && member.status === "active",
      ).length,
      members: (members ?? []).map((member) => ({
        memberId: member.id,
        userId: member.user_id,
        name: member.profiles?.full_name ?? null,
        email: member.profiles?.email ?? null,
        role: member.role,
        status: member.status,
        explicitPermissions: member.member_permissions ?? [],
      })),
    },
    null,
    2,
  ),
);
