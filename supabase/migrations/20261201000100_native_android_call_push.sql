-- Native Android (.apk) FCM device registration for simultaneous multi-device call ringing.
-- Additive only: works alongside existing Web Push (call_push_subscriptions) for PCs/laptops.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table if not exists public.native_call_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  platform text not null default 'android' check (platform in ('android')),
  fcm_token text not null unique check (octet_length(fcm_token) between 32 and 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.native_call_push_devices enable row level security;
revoke all on public.native_call_push_devices from public, anon, authenticated;
grant all on public.native_call_push_devices to service_role;
create index if not exists native_call_push_devices_user_idx on public.native_call_push_devices(user_id);

create or replace function public.register_native_call_push(
  p_fcm_token text,
  p_platform text default 'android'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
begin
  if not public.call_push_session_active() then
    raise exception 'Active session required' using errcode = '42501';
  end if;
  if p_platform <> 'android'
     or p_fcm_token is null
     or octet_length(p_fcm_token) not between 32 and 4096
     or p_fcm_token ~ '[[:space:]]' then
    raise exception 'Invalid FCM token' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 1043));

  if not exists (select 1 from public.native_call_push_devices where fcm_token = p_fcm_token)
     and (select count(*) from public.native_call_push_devices where user_id = auth.uid()) >= 10 then
    -- Prune oldest device for this user so re-installs never hit a hard wall
    delete from public.native_call_push_devices
    where id in (
      select id from public.native_call_push_devices
      where user_id = auth.uid()
      order by updated_at asc
      limit 1
    );
  end if;

  insert into public.native_call_push_devices(user_id, session_id, platform, fcm_token)
  values (auth.uid(), sid, p_platform, p_fcm_token)
  on conflict (fcm_token) do update
    set user_id = excluded.user_id,
        session_id = excluded.session_id,
        platform = excluded.platform,
        updated_at = now();
end;
$$;

create or replace function public.disable_native_call_push(
  p_fcm_token text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  delete from public.native_call_push_devices
  where user_id = auth.uid()
    and (p_fcm_token is null or fcm_token = p_fcm_token);
end;
$$;

revoke all on function public.register_native_call_push(text, text), public.disable_native_call_push(text) from public, anon;
grant execute on function public.register_native_call_push(text, text), public.disable_native_call_push(text) to authenticated;

commit;
