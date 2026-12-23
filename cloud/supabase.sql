-- Облако Interia. Выполните один раз: Supabase, SQL Editor, вставить всё, Run.
-- Повторный запуск ничего не ломает.

create table if not exists public.interia_sync (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  rev integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint interia_sync_size check (octet_length(data::text) < 4000000)
);

-- Каждый видит и меняет только свою строку.
alter table public.interia_sync enable row level security;
drop policy if exists "interia: своя строка" on public.interia_sync;
create policy "interia: своя строка" on public.interia_sync for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on table public.interia_sync from anon;
grant select, insert, update, delete on table public.interia_sync to authenticated;

-- Удаление собственного аккаунта вместе с данными.
create or replace function public.interia_forget() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.interia_forget() from public, anon;
grant execute on function public.interia_forget() to authenticated;
