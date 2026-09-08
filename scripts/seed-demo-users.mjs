/**
 * DEV ONLY — creates demo accounts for clicking through the interface by hand.
 *
 * Run with:  npm run seed:demo
 * Remove with: npm run seed:demo -- --remove
 *
 * Deliberately does NOT create a Primary Admin. The real organization allows exactly one,
 * and seeding a fake one would occupy that slot and block the genuine bootstrap when the
 * designated Primary Admin first signs in. To see the Primary Admin view, sign in as the
 * address configured in app_config instead.
 *
 * These addresses avoid the `rh-test-*` pattern on purpose, so the automated test
 * teardown (dev_purge_test_data) leaves them alone.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

export const DEMO_PASSWORD = "RobotsHelper!2026";

const ACCOUNTS = [
  {
    email: "demo.admin@example.com",
    name: "Ada Lovelace",
    role: "administrator",
    status: "active",
    // accessibility.read_aloud and messages.delete_any are Primary-Admin-only by
    // default (Module 1 / Module 4). Granted here ONLY so the demo account can produce
    // real Read Aloud and admin-deletion evidence for screenshots and manual testing —
    // this is not a production grant and is called out as such in every completion
    // report that relies on it.
    grants: ["accessibility.read_aloud", "messages.delete_any"],
    note: "Full management permissions, plus Read Aloud and message.delete_any for demo evidence only",
  },
  {
    email: "demo.leader@example.com",
    name: "Grace Hopper",
    role: "team_leader",
    status: "active",
    // Team Leader has NO role defaults by design — everything is granted per person.
    // These two show the per-member grant model actually working.
    grants: ["teams.manage_members", "members.invite"],
    note: "Only the two permissions granted to her personally",
  },
  {
    email: "demo.member@example.com",
    name: "Alan Turing",
    role: "team_member",
    status: "active",
    note: "No permissions at all",
  },
  {
    email: "demo.suspended@example.com",
    name: "Sam Suspended",
    role: "administrator",
    status: "suspended",
    note: "Signs in, then hits Account disabled",
  },
  {
    email: "demo.invited@example.com",
    name: "Ivy Invited",
    role: "team_member",
    status: "invited",
    note: "Signs in, then hits Invitation pending",
  },
  {
    email: "demo.outsider@example.com",
    name: "Nomad Ned",
    role: null,
    status: null,
    note: "Authenticates but is not a member — hits No access",
  },
];

async function remove() {
  for (const { email } of ACCOUNTS) {
    const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
    const user = data?.users.find((u) => u.email === email);
    if (!user) continue;
    await admin.from("member_permissions").delete().in(
      "org_member_id",
      (await admin.from("org_members").select("id").eq("user_id", user.id)).data?.map((r) => r.id) ??
        [],
    );
    await admin.from("org_members").delete().eq("user_id", user.id);
    await admin.auth.admin.deleteUser(user.id);
    console.log(`removed ${email}`);
  }
}

async function seed() {
  const { data: org, error: orgError } = await admin
    .from("organizations")
    .select("id, name")
    .eq("slug", "robots-helper")
    .single();
  if (orgError || !org) throw new Error(`Could not find the organization: ${orgError?.message}`);

  const { data: existing } = await admin.auth.admin.listUsers({ perPage: 200 });

  for (const account of ACCOUNTS) {
    let user = existing?.users.find((u) => u.email === account.email);

    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email: account.email,
        password: DEMO_PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: account.name },
      });
      if (error) {
        console.log(`  skip ${account.email}: ${error.message}`);
        continue;
      }
      user = data.user;
    } else {
      // Keep the password predictable across re-runs.
      await admin.auth.admin.updateUserById(user.id, { password: DEMO_PASSWORD });
    }

    if (!account.role) {
      console.log(`  ${account.email.padEnd(30)} (no membership)`);
      continue;
    }

    const { data: member } = await admin
      .from("org_members")
      .upsert(
        { org_id: org.id, user_id: user.id, role: account.role, status: account.status },
        { onConflict: "org_id,user_id" },
      )
      .select("id")
      .single();

    for (const key of account.grants ?? []) {
      await admin.from("member_permissions").upsert(
        { org_member_id: member.id, permission_key: key, granted: true },
        { onConflict: "org_member_id,permission_key" },
      );
    }

    console.log(`  ${account.email.padEnd(30)} ${account.role}/${account.status}`);
  }

  console.log(`\nAll demo accounts use the password: ${DEMO_PASSWORD}`);
  console.log(`Organization: ${org.name}`);
}

if (process.argv.includes("--remove")) await remove();
else await seed();
