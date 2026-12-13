-- Owner decision 2026-12-06: every account is a BailaCue admin for now.
-- This relies on public sign-up staying disabled in Supabase Auth: if sign-up
-- is re-enabled, drop this trigger first.
-- Undo: drop trigger bailacue_new_user_is_admin on auth.users;
create or replace function public.bailacue_grant_admin_to_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  begin
    insert into public.bailacue_web_admins (user_id)
    values (new.id)
    on conflict do nothing;
  exception when others then
    raise warning 'bailacue admin grant failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.bailacue_grant_admin_to_new_user() from public, anon, authenticated;

drop trigger if exists bailacue_new_user_is_admin on auth.users;
create trigger bailacue_new_user_is_admin
  after insert on auth.users
  for each row execute function public.bailacue_grant_admin_to_new_user();
