import { readFileSync, writeFileSync } from "node:fs";

// Restore only the authorization definitions that the MFA migration extended.
// Existing meeting, invitation, and tenant policies are not regenerated here.
function definition(file, name) {
  const source = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const start = source.indexOf(`create or replace function public.${name}(`);
  const end = source.indexOf("$$;", start);
  if (start < 0 || end < 0) throw new Error(`Missing definition: ${name}`);
  return source.slice(start, end + 3);
}

const helperSource = "supabase/migrations/20260825000200_helper_functions.sql";
const functions = ["is_org_member", "current_org_role", "current_org_id", "has_permission", "current_permissions"]
  .map((name) => definition(helperSource, name));
functions.push(definition("supabase/migrations/20260907000200_chat_functions.sql", "is_conversation_participant"));
functions.push(definition("supabase/migrations/20260825000300_primary_admin_protection.sql", "transfer_primary_admin"));

const policies = `-- Horace's revised requirement: approved-member sign-in without platform MFA.
-- Forward migration after Module 12. RLS, role checks, and meeting fixes stay enabled.
-- No users, MFA factors, enrollment timestamps, or business records are rewritten.

-- Remove only Module 12's named MFA policies, including tables added since rollout.
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
    where schemaname = 'public'
      and (policyname = 'module12_mfa_required'
        or (tablename in ('org_members', 'profiles') and policyname in (
          'module12_mfa_select', 'module12_mfa_insert', 'module12_mfa_update', 'module12_mfa_delete'))
        or (tablename = 'org_members' and policyname = 'org_members_mfa_setup_own'))
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end;
$$;
`;
const cleanup = `-- The retired enrollment API and helper have no remaining app callers.
-- No CASCADE: an unexpected catalog dependency aborts rather than removing other rules.
drop function if exists public.mark_mfa_enrolled();
drop function if exists public.session_mfa_satisfied();

delete from public.member_permissions where permission_key = 'security.mfa_required';
delete from public.role_permissions where permission_key = 'security.mfa_required';
delete from public.permissions where key = 'security.mfa_required';
`;
const body = policies + "\n" + functions.join("\n\n") + "\n\n" + cleanup;
const migration = "supabase/migrations/20261012000400_module12_remove_mfa.sql";
writeFileSync(migration, body, "utf8");
writeFileSync("output/module12/APPLY_MODULE12_REMOVE_MFA.sql",
  `-- Apply ONLY this forward correction to the existing project; do not rerun the full schema.\n-- Source: ${migration}\nbegin;\n\n${body}\ncommit;\n`, "utf8");

// Targeted rollback for a coordinated app rollback, preserving previously enrolled factors.
const mfa = readFileSync("supabase/migrations/20261012000200_module12_database_mfa.sql", "utf8");
writeFileSync("output/module12/ROLLBACK_MODULE12_REMOVE_MFA.sql",
  `-- Restore MFA only together with the previous application version.\n-- Existing MFA factors/timestamps were retained by the removal migration.\nbegin;\n\n${mfa}\n\ninsert into public.permissions (key, description, hidden)\nvalues ('security.mfa_required', 'This role is required to enrol in two-factor authentication', false)\non conflict (key) do update set description = excluded.description, hidden = excluded.hidden;\ninsert into public.role_permissions (role, permission_key)\nvalues ('administrator', 'security.mfa_required') on conflict do nothing;\ncommit;\n`, "utf8");
console.log("Generated MFA removal migration, targeted apply file, and coordinated rollback (not applied).");
