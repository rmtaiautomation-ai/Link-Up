import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !publishableKey || !secret) {
  throw new Error("Missing Supabase credentials in .env.local");
}

const apply = process.argv.includes("--apply");
const MIKE_EMAIL = "mike.robotshelper@gmail.com";
const HORACE_EMAIL = "robotshelper@gmail.com";
const ROMMEL_EMAIL = "rommeltima07@gmail.com";
const READ_ALOUD = "accessibility.read_aloud";

const service = createClient(url, secret, { auth: { persistSession: false } });

const { data: org, error: orgError } = await service
  .from("organizations")
  .select("id")
  .eq("slug", "robots-helper")
  .single();
if (orgError || !org) throw new Error(`Organization lookup failed: ${orgError?.message}`);

const { data: members, error: memberError } = await service
  .from("org_members")
  .select("id, user_id, role, status, profiles(email), member_permissions(permission_key, granted)")
  .eq("org_id", org.id)
  .is("removed_at", null);
if (memberError || !members) throw new Error(`Membership lookup failed: ${memberError?.message}`);

const byEmail = new Map(members.map((member) => [member.profiles?.email, member]));
const mike = byEmail.get(MIKE_EMAIL);
const horace = byEmail.get(HORACE_EMAIL);
const rommel = byEmail.get(ROMMEL_EMAIL);
if (!mike || !horace || !rommel) throw new Error("Mike, Horace, and Rommel must all be active members");

const primaryAdmins = members.filter(
  (member) => member.role === "primary_admin" && member.status === "active",
);
if (primaryAdmins.length !== 1 || primaryAdmins[0].id !== mike.id) {
  throw new Error("Refusing to proceed: the expected precondition is Mike as the one active Primary Admin");
}
if (horace.role !== "administrator" || rommel.role !== "administrator") {
  throw new Error("Refusing to proceed: Horace and Rommel must currently be Administrators");
}

const horaceWorkaround = horace.member_permissions ?? [];
if (
  horaceWorkaround.length !== 17 ||
  horaceWorkaround.some((permission) => permission.granted !== true)
) {
  throw new Error(
    "Refusing to remove Horace's explicit permissions because they no longer match the 17-grant workaround",
  );
}

console.log(
  JSON.stringify(
    {
      current: { primaryAdmin: MIKE_EMAIL, horaceExplicitPermissions: horaceWorkaround.length },
      intended: {
        primaryAdmin: HORACE_EMAIL,
        administratorsWithReadAloud: [MIKE_EMAIL, ROMMEL_EMAIL],
        horaceExplicitPermissions: 0,
        configuredPrimaryAdminEmail: HORACE_EMAIL,
      },
      mode: apply ? "apply" : "dry-run",
    },
    null,
    2,
  ),
);

if (!apply) process.exit(0);

// Use the protected transfer RPC as the current Primary Admin. generateLink creates a
// one-time token without changing or learning Mike's password and without sending mail.
const { data: link, error: linkError } = await service.auth.admin.generateLink({
  type: "magiclink",
  email: MIKE_EMAIL,
});
if (linkError || !link?.properties?.hashed_token) {
  throw new Error(`Could not create one-time transfer session: ${linkError?.message}`);
}

const mikeClient = createClient(url, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { error: verifyError } = await mikeClient.auth.verifyOtp({
  token_hash: link.properties.hashed_token,
  type: "magiclink",
});
if (verifyError) throw new Error(`Could not authenticate the current Primary Admin: ${verifyError.message}`);

const { error: transferError } = await mikeClient.rpc("transfer_primary_admin", {
  p_target_user_id: horace.user_id,
});
if (transferError) throw new Error(`Primary Admin transfer failed: ${transferError.message}`);

const { error: configError } = await service
  .from("app_config")
  .update({ value: HORACE_EMAIL })
  .eq("key", "primary_admin_email");
if (configError) throw new Error(`Could not restore primary_admin_email: ${configError.message}`);

const { error: cleanupError } = await service
  .from("member_permissions")
  .delete()
  .eq("org_member_id", horace.id);
if (cleanupError) throw new Error(`Could not remove Horace's workaround grants: ${cleanupError.message}`);

const { error: grantsError } = await service.from("member_permissions").upsert(
  [mike.id, rommel.id].map((memberId) => ({
    org_member_id: memberId,
    permission_key: READ_ALOUD,
    granted: true,
    granted_by: horace.user_id,
    granted_at: new Date().toISOString(),
  })),
  { onConflict: "org_member_id,permission_key" },
);
if (grantsError) throw new Error(`Could not grant Administrator test access: ${grantsError.message}`);

const { data: finalMembers, error: finalError } = await service
  .from("org_members")
  .select("id, role, status, profiles(email), member_permissions(permission_key, granted)")
  .eq("org_id", org.id)
  .is("removed_at", null);
if (finalError || !finalMembers) throw new Error(`Final verification failed: ${finalError?.message}`);

const finalByEmail = new Map(finalMembers.map((member) => [member.profiles?.email, member]));
const finalPrimary = finalMembers.filter(
  (member) => member.role === "primary_admin" && member.status === "active",
);
const finalHorace = finalByEmail.get(HORACE_EMAIL);
const finalMike = finalByEmail.get(MIKE_EMAIL);
const finalRommel = finalByEmail.get(ROMMEL_EMAIL);
const hasReadAloud = (member) =>
  member?.member_permissions?.some(
    (permission) => permission.permission_key === READ_ALOUD && permission.granted,
  );

if (
  finalPrimary.length !== 1 ||
  finalPrimary[0].profiles?.email !== HORACE_EMAIL ||
  finalMike?.role !== "administrator" ||
  finalRommel?.role !== "administrator" ||
  (finalHorace?.member_permissions?.length ?? 0) !== 0 ||
  !hasReadAloud(finalMike) ||
  !hasReadAloud(finalRommel)
) {
  throw new Error("Final role/permission verification did not match the Module 11 correction");
}

console.log("Module 11 live role correction verified.");
