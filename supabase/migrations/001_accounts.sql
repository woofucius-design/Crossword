-- Accounts for LEXICON. Paste into the Supabase SQL editor, or run with the
-- Supabase CLI. Login itself (emails, Google) is handled by Supabase.
--
-- One row per player holding everything they've earned. The app merges devices
-- itself, so the database only has to keep the row private and refuse writes
-- based on an out-of-date copy.

create table public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  -- Years of play is a few hundred KB. This only stops abuse.
  constraint progress_size check (octet_length(data::text) < 2000000)
);

alter table public.progress enable row level security;
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

create policy "Players read their own progress" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Players create their own progress" on public.progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Players update their own progress" on public.progress
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.touch_progress() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger progress_touched before update on public.progress
  for each row execute function public.touch_progress();

-- "Delete my account" in the app. Takes no argument, so it can only ever
-- delete the caller; their progress goes with them through the cascade.
create function public.delete_own_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not logged in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
