-- Solve reports from players who chose to share them. Paste into the Supabase
-- SQL editor. Works without 001_accounts.sql.
--
-- The app can add and delete reports only through the two functions below, and
-- can never read any. A player's id is a random secret that stays on their
-- device; the first six characters are the code they can give you.

create table public.solve_reports (
  attempt uuid primary key,
  player uuid not null,
  data jsonb not null,
  first_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index solve_reports_player on public.solve_reports (player);

alter table public.solve_reports enable row level security;
revoke all on public.solve_reports from public, anon, authenticated;

create function public.submit_solve_report(p_player uuid, p_attempt uuid, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_player is null or p_attempt is null or jsonb_typeof(p_data) is distinct from 'object'
     or octet_length(p_data::text) > 60000 then
    raise exception 'not a report';
  end if;
  -- Anyone can call this, so cap what one player, and everyone, can store.
  if not exists (select 1 from public.solve_reports where attempt = p_attempt)
     and ((select count(*) from public.solve_reports where player = p_player) >= 500
          or (select count(*) from public.solve_reports) >= 20000) then
    raise exception 'full';
  end if;
  insert into public.solve_reports (attempt, player, data) values (p_attempt, p_player, p_data)
  on conflict (attempt) do update set data = excluded.data, updated_at = now()
    where public.solve_reports.player = excluded.player;
end $$;

create function public.delete_solve_reports(p_player uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.solve_reports where player = p_player;
$$;

revoke all on function public.submit_solve_report(uuid, uuid, jsonb) from public;
revoke all on function public.delete_solve_reports(uuid) from public;
grant execute on function public.submit_solve_report(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function public.delete_solve_reports(uuid) to anon, authenticated;
