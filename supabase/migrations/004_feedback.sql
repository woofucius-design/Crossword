-- What players tell us, and crashes they choose to report. Paste into the Supabase SQL
-- editor. Works without the others.
--
-- The app can only add to it, through the function below, and can never read any.

create table public.feedback (
  id uuid primary key,
  data jsonb not null,
  at timestamptz not null default now()
);

alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;

create function public.submit_feedback(p_id uuid, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text) > 12000 then
    raise exception 'not feedback';
  end if;
  -- Anyone can call this, so cap what can pile up in an hour, and in all.
  if (select count(*) from public.feedback where at > now() - interval '1 hour') >= 300
     or (select count(*) from public.feedback) >= 20000 then
    raise exception 'full';
  end if;
  -- Sent twice over a bad connection, it is kept once.
  insert into public.feedback (id, data) values (p_id, p_data) on conflict (id) do nothing;
end $$;

revoke all on function public.submit_feedback(uuid, jsonb) from public;
grant execute on function public.submit_feedback(uuid, jsonb) to anon, authenticated;
