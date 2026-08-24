-- Robots Helper — Module 1, Phase 2
-- 05. One identity per person, and the Primary Admin bootstrap.
--
-- Two jobs, both server-side, both out of reach of any client:
--   1. Create exactly one profile row per auth user, whichever way they signed in.
--   2. If the new user's VERIFIED email matches the designated Primary Admin address
--      in app_config, seed their org_members row as primary_admin.
--
-- No client flag. No dashboard click. No hard-coded UUID.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_admin_email text;
  v_org_id      uuid;
begin
  -- One profile per auth user. ON CONFLICT matters because this function also runs
  -- on email verification, when the profile already exists.
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    ),
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    )
  )
  on conflict (id) do update
    set email      = excluded.email,
        -- Never overwrite something the user has already set with an OAuth default.
        full_name  = coalesce(public.profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);

  -- An unverified email proves nothing about who owns it, so it can never bootstrap
  -- an administrator. The UPDATE trigger below re-runs this once verification lands.
  if new.email_confirmed_at is null then
    return new;
  end if;

  select value into v_admin_email
  from public.app_config
  where key = 'primary_admin_email';

  if v_admin_email is null
     or v_admin_email = ''
     or lower(new.email) is distinct from lower(v_admin_email) then
    return new;
  end if;

  select id into v_org_id
  from public.organizations
  where slug = 'robots-helper';

  if v_org_id is null then
    return new;
  end if;

  -- Guarded twice over: the unique(org_id, user_id) constraint and the partial unique
  -- index that permits only one Primary Admin. If either fires, the sign-in still
  -- succeeds — bootstrapping is a convenience, never a reason to fail authentication.
  begin
    insert into public.org_members (org_id, user_id, role, status)
    values (v_org_id, new.id, 'primary_admin', 'active');

    perform public.log_audit(
      v_org_id,
      'primary_admin.seeded',
      'org_member',
      null,
      jsonb_build_object('user_id', new.id, 'email', new.email)
    );
  exception
    when unique_violation then
      null;
  end;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Email/password sign-ups arrive unverified, so the bootstrap cannot run at insert
-- time. This fires the moment the address is confirmed.
create trigger on_auth_user_verified
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_new_user();

-- Nothing calls this but the two triggers above. Revoked from PUBLIC (which is what
-- actually holds the default EXECUTE grant), not from anon/authenticated by name.
revoke execute on function public.handle_new_user() from public;

comment on function public.handle_new_user() is
  'Runs on sign-up and on email verification. Creates one profile per auth user and '
  'seeds the Primary Admin when the verified email matches app_config.';
