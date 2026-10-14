-- Apply this forward correction only; do not rerun the full schema.
begin;
-- Manual client updates only. No existing client or activity rows are rewritten.
-- The live audit showed clients_select_org was the only clients policy.

create or replace function public.can_manage_client_pipeline(p_client_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.clients c
    where c.id = p_client_id and public.is_org_member(c.org_id)
      and (
        public.current_org_role(c.org_id) = 'primary_admin'
        or (
          public.has_permission(c.org_id, 'teams.manage_clients')
          and (
            public.current_org_role(c.org_id) = 'administrator'
            or exists (
              select 1 from public.team_members tm
              join public.teams t on t.id = tm.team_id
              where tm.team_id = c.responsible_team_id and tm.user_id = auth.uid()
                and tm.removed_at is null and t.org_id = c.org_id and t.archived_at is null
            )
          )
        )
      )
  );
$$;
revoke all on function public.can_manage_client_pipeline(uuid) from public, anon;
grant execute on function public.can_manage_client_pipeline(uuid) to authenticated;

drop policy if exists clients_update_authorized on public.clients;
create policy clients_update_authorized on public.clients for update to authenticated
using (public.can_manage_client_pipeline(id))
with check (public.is_org_member(org_id));

-- The policy must not let a permission holder change ownership or use the REST
-- API to edit unrelated client fields. Admin archive/restore remains supported.
create or replace function public.guard_client_update()
returns trigger language plpgsql set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null then return new; end if; -- trusted service/integration callers
  if new.id is distinct from old.id or new.org_id is distinct from old.org_id then
    raise exception 'Client identity and organization cannot be changed.' using errcode = '42501';
  end if;
  if not public.can_manage_client_pipeline(old.id) then
    raise exception 'You do not have permission to update this client.' using errcode = '42501';
  end if;
  if new.responsible_team_id is distinct from old.responsible_team_id
    and new.responsible_team_id is not null and not exists (
      select 1 from public.teams t where t.id = new.responsible_team_id
        and t.org_id = old.org_id and t.archived_at is null
    ) then
    raise exception 'The responsible team must belong to this organization.' using errcode = '42501';
  end if;
  if public.current_org_role(old.org_id) not in ('primary_admin', 'administrator')
    and (to_jsonb(new) - array['pipeline_stage', 'outcome', 'last_activity_at'])
      is distinct from (to_jsonb(old) - array['pipeline_stage', 'outcome', 'last_activity_at']) then
    raise exception 'Only administrators may change other client fields.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists clients_guard_update on public.clients;
create trigger clients_guard_update before update on public.clients
for each row execute function public.guard_client_update();

-- The row update and its history entry succeed or roll back together. A no-op,
-- denied update, or a service webhook refresh creates no manual pipeline event.
create or replace function public.record_manual_client_pipeline_change()
returns trigger language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is not null and (
    new.pipeline_stage is distinct from old.pipeline_stage or new.outcome is distinct from old.outcome
  ) then
    insert into public.client_activities (client_id, author_id, type, details)
    values (new.id, auth.uid(), 'pipeline_updated', jsonb_build_object(
      'pipelineStage', new.pipeline_stage, 'outcome', new.outcome,
      'previousPipelineStage', old.pipeline_stage, 'previousOutcome', old.outcome
    ));
  end if;
  return new;
end;
$$;
drop trigger if exists clients_record_manual_pipeline on public.clients;
create trigger clients_record_manual_pipeline after update of pipeline_stage, outcome on public.clients
for each row execute function public.record_manual_client_pipeline_change();
revoke all on function public.guard_client_update(), public.record_manual_client_pipeline_change()
from public, anon, authenticated;

commit;
