import { readFileSync, writeFileSync } from "node:fs";

function definition(file, name) {
  const source = readFileSync(file, "utf8");
  const start = source.indexOf(`create or replace function public.${name}(`);
  const end = source.indexOf("$$;", start);
  if (start < 0 || end < 0) throw new Error(`Missing function definition: ${name}`);
  return source.slice(start, end + 3);
}
const helperSource = "supabase/migrations/20260825000200_helper_functions.sql";
const functions = ["is_org_member", "current_org_role", "current_org_id", "has_permission", "current_permissions"]
  .map((name) => {
    const original = definition(helperSource, name);
    // Each function's first membership predicate is the current caller's active row.
    const guarded = original.replace(/and m\.removed_at is null/, "and m.removed_at is null\n      and public.session_mfa_satisfied()");
    if (guarded === original) throw new Error(`MFA guard insertion failed: ${name}`);
    return guarded;
  });
const transfer = definition("supabase/migrations/20260825000300_primary_admin_protection.sql", "transfer_primary_admin")
  .replace("begin\n", "begin\n  if not public.session_mfa_satisfied() then\n    raise exception 'Complete MFA before transferring Primary Admin.' using errcode = '42501';\n  end if;\n")
  .replace("begin\r\n", "begin\r\n  if not public.session_mfa_satisfied() then\r\n    raise exception 'Complete MFA before transferring Primary Admin.' using errcode = '42501';\r\n  end if;\r\n");
if (!transfer.includes("Complete MFA before transferring")) throw new Error("Primary Admin MFA guard insertion failed.");
const participant = definition("supabase/migrations/20260907000200_chat_functions.sql", "is_conversation_participant")
  .replace(/select\s+exists/, "select public.session_mfa_satisfied() and (exists")
  .replace(/\);\s*\$\$;/, () => "));\n$$;");
if (!participant.includes("session_mfa_satisfied() and (exists")) throw new Error("Conversation MFA guard insertion failed.");
const policy = `-- Module 12 database MFA: UI redirects alone do not protect direct REST/RPC requests.
-- https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins
-- Apply after the Module 12 security migration. No account records are rewritten.

create or replace function public.session_mfa_satisfied()
returns boolean language sql stable security definer set search_path = public, pg_catalog
as $$
  select coalesce((auth.jwt()->>'aal') = 'aal2', false) or (
    not exists (
      select 1 from public.org_members m where m.user_id = auth.uid()
        and m.status = 'active' and m.removed_at is null
        and m.role in ('primary_admin', 'administrator')
    ) and not exists (
      select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
    )
  );
$$;
revoke all on function public.session_mfa_satisfied() from public, anon;
grant execute on function public.session_mfa_satisfied() to authenticated;

-- Existing permissive policies remain in place; this extra condition cannot grant access.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('org_members', 'profiles')
  loop
    execute format('drop policy if exists module12_mfa_required on public.%I', r.relname);
    execute format('create policy module12_mfa_required on public.%I as restrictive for all to authenticated using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()))', r.relname);
  end loop;
end;
$$;

-- Allow only the caller's own active membership/profile metadata for the enrollment gate.
drop policy if exists org_members_mfa_setup_own on public.org_members;
create policy org_members_mfa_setup_own on public.org_members for select to authenticated
using (user_id = auth.uid() and status = 'active' and removed_at is null);
drop policy if exists module12_mfa_select on public.org_members;
create policy module12_mfa_select on public.org_members as restrictive for select to authenticated
using (user_id = auth.uid() or (select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_insert on public.org_members;
create policy module12_mfa_insert on public.org_members as restrictive for insert to authenticated
with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_update on public.org_members;
create policy module12_mfa_update on public.org_members as restrictive for update to authenticated
using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_delete on public.org_members;
create policy module12_mfa_delete on public.org_members as restrictive for delete to authenticated
using ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_select on public.profiles;
create policy module12_mfa_select on public.profiles as restrictive for select to authenticated
using (id = auth.uid() or (select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_insert on public.profiles;
create policy module12_mfa_insert on public.profiles as restrictive for insert to authenticated
with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_update on public.profiles;
create policy module12_mfa_update on public.profiles as restrictive for update to authenticated
using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()));

create or replace function public.mark_mfa_enrolled()
returns void language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verify a second factor first.' using errcode = '42501';
  end if;
  update public.org_members set mfa_enrolled_at = now()
  where user_id = auth.uid() and status = 'active' and removed_at is null and mfa_enrolled_at is null;
end;
$$;
revoke all on function public.mark_mfa_enrolled() from public, anon;
grant execute on function public.mark_mfa_enrolled() to authenticated;
`;
writeFileSync("supabase/migrations/20261012000200_module12_database_mfa.sql", policy + "\n" + functions.join("\n\n") + "\n\n" + participant + "\n\n" + transfer + "\n", "utf8");
console.log("Generated Module 12 database MFA migration from existing authorization definitions (not applied).");
