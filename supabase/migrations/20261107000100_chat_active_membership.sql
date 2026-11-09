-- Module 12 finalization: active membership is required for every chat access path.
-- Prepared November 7, 2026. Apply this single additive correction to the existing
-- project; do not rerun the fresh-install schema or historical migration bundles.
-- No stored customer data, role defaults, MFA or integration settings are changed.
begin;

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and public.is_org_member(c.org_id)
      and (
        exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = c.id and cp.user_id = auth.uid()
        )
        or (
          c.kind = 'team'
          and exists (
            select 1 from public.team_members tm
            where tm.team_id = c.team_id
              and tm.user_id = auth.uid()
              and tm.removed_at is null
          )
        )
      )
  );
$$;

revoke execute on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated;

comment on function public.is_conversation_participant(uuid) is
  'Active organization membership is required for direct and team chat. Existing '
  'explicit participation and live, non-removed team membership remain the access paths.';

commit;
