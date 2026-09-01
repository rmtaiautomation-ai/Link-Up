  -- Robots Helper — Module 1, Phase 3 fix
  -- 07. Close the anonymous execute hole on SECURITY DEFINER functions.
  --
  -- WHY THIS EXISTS
  --
  -- Migration 04 revoked EXECUTE from PUBLIC, on the reasoning that PUBLIC is where
  -- Postgres puts the default grant. That is true for a stock Postgres database, but
  -- Supabase additionally runs ALTER DEFAULT PRIVILEGES to grant EXECUTE on every new
  -- function to anon, authenticated and service_role BY NAME. Revoking from PUBLIC does
  -- not touch a grant held directly by anon.
  --
  -- The result was that log_audit() — SECURITY DEFINER, and therefore bypassing the
  -- audit table's RLS — stayed callable by an unauthenticated caller holding nothing but
  -- the publishable key. Its membership check is deliberately skipped when auth.uid() is
  -- null so that server-side triggers can write, so anon calls sailed straight through.
  --
  -- Proven, not assumed: a Phase 3 test called the RPC with the publishable key and got
  -- HTTP 204 with a row written. After this migration the same call is refused.

  revoke execute on function
    public.is_org_member(uuid),
    public.current_org_role(uuid),
    public.current_org_id(),
    public.shares_active_org(uuid),
    public.team_org_id(uuid),
    public.member_org_id(uuid),
    public.has_permission(uuid, text),
    public.current_permissions(uuid),
    public.holds_permission_anywhere(text),
    public.permission_is_visible(text),
    public.transfer_primary_admin(uuid),
    public.log_audit(uuid, text, text, uuid, jsonb),
    public.primary_admin_change_allowed(),
    public.protect_primary_admin(),
    public.handle_new_user()
  from anon;

  -- The guard's internals are not part of anyone's surface, authenticated included.
  revoke execute on function
    public.primary_admin_change_allowed(),
    public.protect_primary_admin(),
    public.handle_new_user()
  from authenticated;

  -- Belt and braces for anything added later: stop granting function EXECUTE to anon by
  -- default. New functions must be granted deliberately rather than inheriting access.
  alter default privileges in schema public revoke execute on functions from anon;

  -- Remove the rows written while proving the hole existed. Named explicitly rather than
  -- matched on "actor is null", because legitimate server-side entries (the Primary Admin
  -- bootstrap) also have a null actor and must survive.
  delete from public.audit_log
  where action in ('probe.anon.write', 'forged.by.anon', 'forged.cross.org', 'forged.direct.insert');
