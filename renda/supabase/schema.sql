-- Renda cloud sync: run this once in the Supabase SQL Editor.
-- One row per account holds that account's whole Renda data as JSON.

create table if not exists public.user_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Row-level security: every account can only ever touch its own row.
alter table public.user_data enable row level security;

drop policy if exists "Read own data"   on public.user_data;
drop policy if exists "Insert own data" on public.user_data;
drop policy if exists "Update own data" on public.user_data;
drop policy if exists "Delete own data" on public.user_data;

create policy "Read own data"   on public.user_data for select
  using ((select auth.uid()) = user_id);
create policy "Insert own data" on public.user_data for insert
  with check ((select auth.uid()) = user_id);
create policy "Update own data" on public.user_data for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Delete own data" on public.user_data for delete
  using ((select auth.uid()) = user_id);

-- The server (not the browser's clock) stamps every change, so devices
-- with different clocks can still tell which copy is newer.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_data_set_updated_at on public.user_data;
create trigger user_data_set_updated_at
  before insert or update on public.user_data
  for each row execute function public.set_updated_at();

-- Lets a signed-in user delete their OWN login. Their saved Renda data goes with it
-- (user_data has "on delete cascade"). It can only ever delete the caller's own account.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
