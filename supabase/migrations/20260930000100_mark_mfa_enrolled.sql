-- Robots Helper — MFA Enrollment
-- A SECURITY DEFINER function to allow a user to mark themselves as MFA enrolled.
-- RLS prevents users from updating their own org_members row directly.

create or replace function public.mark_mfa_enrolled()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.org_members
  set mfa_enrolled_at = now()
  where user_id = auth.uid() and mfa_enrolled_at is null;
end;
$$;

grant execute on function public.mark_mfa_enrolled() to authenticated;
