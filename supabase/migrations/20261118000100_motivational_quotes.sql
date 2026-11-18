-- Robots Helper — Motivational Quotes
-- Team Motivation Tab: Motivational quotes and peer inspire reactions.

-- ---------------------------------------------------------------------------
-- 1. Table: motivational_quotes
-- ---------------------------------------------------------------------------
create table if not exists public.motivational_quotes (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  content     text not null check (char_length(trim(content)) > 0 and char_length(content) <= 1000),
  attribution text check (attribution is null or char_length(attribution) <= 150),
  is_pinned   boolean not null default false,
  created_at  timestamptz not null default now()
);

comment on table public.motivational_quotes is
  'Motivational quotes and encouragement shared within an organization.';

create index if not exists motivational_quotes_org_pinned_created_idx
  on public.motivational_quotes (org_id, is_pinned desc, created_at desc);

create index if not exists motivational_quotes_author_idx
  on public.motivational_quotes (author_id);

-- ---------------------------------------------------------------------------
-- 2. Table: motivational_quote_reactions (Inspire / Like)
-- ---------------------------------------------------------------------------
create table if not exists public.motivational_quote_reactions (
  quote_id   uuid not null references public.motivational_quotes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (quote_id, user_id)
);

comment on table public.motivational_quote_reactions is
  'Inspire reactions / likes given to motivational quotes by colleagues.';

create index if not exists motivational_quote_reactions_user_idx
  on public.motivational_quote_reactions (user_id);

-- ---------------------------------------------------------------------------
-- 3. Row Level Security & Policies
-- ---------------------------------------------------------------------------
alter table public.motivational_quotes enable row level security;
alter table public.motivational_quote_reactions enable row level security;

-- motivational_quotes SELECT
drop policy if exists motivational_quotes_select_same_org on public.motivational_quotes;
create policy motivational_quotes_select_same_org
  on public.motivational_quotes for select
  to authenticated
  using (public.is_org_member(org_id));

-- motivational_quotes INSERT (any active org member posting as themselves)
drop policy if exists motivational_quotes_insert_same_org on public.motivational_quotes;
create policy motivational_quotes_insert_same_org
  on public.motivational_quotes for insert
  to authenticated
  with check (
    public.is_org_member(org_id)
    and author_id = auth.uid()
  );

-- motivational_quotes UPDATE (author can edit, admin can pin or moderate)
drop policy if exists motivational_quotes_update_policy on public.motivational_quotes;
create policy motivational_quotes_update_policy
  on public.motivational_quotes for update
  to authenticated
  using (
    public.is_org_member(org_id)
    and (
      author_id = auth.uid()
      or public.current_org_role(org_id) in ('primary_admin'::public.org_role, 'administrator'::public.org_role)
    )
  )
  with check (
    public.is_org_member(org_id)
    and (
      author_id = auth.uid()
      or public.current_org_role(org_id) in ('primary_admin'::public.org_role, 'administrator'::public.org_role)
    )
  );

-- motivational_quotes DELETE (author or admin can remove)
drop policy if exists motivational_quotes_delete_policy on public.motivational_quotes;
create policy motivational_quotes_delete_policy
  on public.motivational_quotes for delete
  to authenticated
  using (
    public.is_org_member(org_id)
    and (
      author_id = auth.uid()
      or public.current_org_role(org_id) in ('primary_admin'::public.org_role, 'administrator'::public.org_role)
    )
  );

-- motivational_quote_reactions SELECT (any active member of quote org)
drop policy if exists motivational_quote_reactions_select_same_org on public.motivational_quote_reactions;
create policy motivational_quote_reactions_select_same_org
  on public.motivational_quote_reactions for select
  to authenticated
  using (
    exists (
      select 1 from public.motivational_quotes q
      where q.id = quote_id
        and public.is_org_member(q.org_id)
    )
  );

-- motivational_quote_reactions INSERT (own reaction only, within shared org)
drop policy if exists motivational_quote_reactions_insert_own on public.motivational_quote_reactions;
create policy motivational_quote_reactions_insert_own
  on public.motivational_quote_reactions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.motivational_quotes q
      where q.id = quote_id
        and public.is_org_member(q.org_id)
    )
  );

-- motivational_quote_reactions DELETE (remove own reaction)
drop policy if exists motivational_quote_reactions_delete_own on public.motivational_quote_reactions;
create policy motivational_quote_reactions_delete_own
  on public.motivational_quote_reactions for delete
  to authenticated
  using (
    user_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- 4. Privileges
-- ---------------------------------------------------------------------------
revoke all on public.motivational_quotes from anon;
revoke all on public.motivational_quote_reactions from anon;

grant select, insert, update, delete on public.motivational_quotes to authenticated;
grant select, insert, delete on public.motivational_quote_reactions to authenticated;
