-- Additive incoming-call push support. No existing data or policy is rewritten.
begin;
create table public.call_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  endpoint text not null unique check (octet_length(endpoint) between 20 and 2048),
  p256dh text not null check (length(p256dh) = 87),
  auth_key text not null check (length(auth_key) = 22),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.call_push_subscriptions enable row level security;
revoke all on public.call_push_subscriptions from public, anon, authenticated;
grant all on public.call_push_subscriptions to service_role;
create index call_push_subscriptions_user_idx on public.call_push_subscriptions(user_id);

create table public.call_push_deliveries (
  signal_id uuid not null references public.call_signals(id) on delete cascade,
  subscription_id uuid not null references public.call_push_subscriptions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(signal_id, subscription_id)
);
alter table public.call_push_deliveries enable row level security;
revoke all on public.call_push_deliveries from public, anon, authenticated;
grant all on public.call_push_deliveries to service_role;

create function public.call_push_session_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif(auth.jwt()->>'session_id','')::uuid and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
      and exists(select 1 from public.org_members m where m.user_id = s.user_id
        and m.status = 'active' and m.removed_at is null)
  );
$$;
revoke all on function public.call_push_session_active() from public, anon;
grant execute on function public.call_push_session_active() to authenticated;

create function public.register_call_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
begin
  if not public.call_push_session_active() then raise exception 'Active session required' using errcode='42501'; end if;
  -- Validate again in SQL: clients cannot bypass validation by calling RPC directly.
  if octet_length(p_endpoint) > 2048 or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com)/[^?#[:space:]]+$'
    or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Invalid push subscription' using errcode='22023';
  end if;
  -- Serialize per-account enrolment limits and permit same-account session renewal only.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 1042));
  if exists(select 1 from public.call_push_subscriptions where endpoint=p_endpoint and user_id<>auth.uid()) then
    raise exception 'Reset device notifications before changing account' using errcode='42501';
  end if;
  if not exists(select 1 from public.call_push_subscriptions where endpoint=p_endpoint)
    and (select count(*) from public.call_push_subscriptions where user_id=auth.uid()) >= 10 then
    raise exception 'Device limit reached' using errcode='54000';
  end if;
  insert into public.call_push_subscriptions(user_id,session_id,endpoint,p256dh,auth_key)
    values(auth.uid(),sid,p_endpoint,p_p256dh,p_auth)
    on conflict(endpoint) do update set session_id=excluded.session_id,p256dh=excluded.p256dh,
      auth_key=excluded.auth_key,updated_at=now()
    where public.call_push_subscriptions.user_id=auth.uid();
  if not found then raise exception 'Reset device notifications before changing account' using errcode='42501'; end if;
end;
$$;

create function public.disable_call_push(p_endpoint text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.call_push_session_active() then raise exception 'Active session required' using errcode='42501'; end if;
  delete from public.call_push_subscriptions where user_id=auth.uid()
    and (p_endpoint is null or endpoint=p_endpoint);
end;
$$;

create function public.call_push_registered(p_endpoint text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.call_push_session_active() and exists(select 1 from public.call_push_subscriptions
    where user_id=auth.uid() and session_id=nullif(auth.jwt()->>'session_id','')::uuid and endpoint=p_endpoint);
$$;
revoke all on function public.register_call_push(text,text,text), public.disable_call_push(text), public.call_push_registered(text) from public, anon;
grant execute on function public.register_call_push(text,text,text), public.disable_call_push(text), public.call_push_registered(text) to authenticated;

-- Only the trusted server may enumerate routing secrets or claim delivery.
create function public.claim_call_push_targets(p_meeting_id uuid, p_caller_id uuid)
returns table(subscription_id uuid, endpoint text, p256dh text, auth_key text, signal_id uuid, expires_at timestamptz)
language sql security definer set search_path = '' as $$
  with eligible as (
    select d.id subscription_id,d.endpoint,d.p256dh,d.auth_key,c.id signal_id,
      c.created_at + interval '35 seconds' expires_at
    from public.call_signals c
    join public.meetings m on m.id=c.meeting_id
    join public.call_push_subscriptions d on d.user_id=c.callee_id
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
    where c.meeting_id=p_meeting_id and c.caller_id=p_caller_id and m.host_id=p_caller_id
      and c.status='ringing' and c.created_at > now()-interval '35 seconds'
      and m.status in ('ringing','active') and m.ended_at is null
      and (s.not_after is null or s.not_after>now())
      and exists(select 1 from public.org_members x where x.org_id=m.org_id
        and x.user_id=c.caller_id and x.status='active' and x.removed_at is null)
      and exists(select 1 from public.org_members x where x.org_id=m.org_id
        and x.user_id=c.callee_id and x.status='active' and x.removed_at is null)
      and (m.team_id is null or exists(select 1 from public.team_members t
        where t.team_id=m.team_id and t.user_id=c.callee_id and t.removed_at is null))
  ), claimed as (
    insert into public.call_push_deliveries(signal_id,subscription_id)
      select e.signal_id,e.subscription_id from eligible e
      on conflict do nothing returning signal_id,subscription_id
  ) select e.* from eligible e join claimed c using(signal_id,subscription_id);
$$;
revoke all on function public.claim_call_push_targets(uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_call_push_targets(uuid,uuid) to service_role;
commit;
