-- Puzzle packs that are paid for. Paste into the Supabase SQL editor after
-- 001_accounts.sql: a pack belongs to an account, so that it can be got back.
--
-- The puzzles live only here, never in the app or its repository, which are both
-- public. Players reach them through three functions: what is for sale, what they
-- own, and the puzzles of what they own. Only the server's own key can add puzzles,
-- hand out a pack or take one back.

create table public.pack_pools (
  -- Starts the ids of its puzzles: `medium` has medium-1, medium-2...
  key text primary key check (key ~ '^[a-z]+$'),
  name text not null,
  -- How many of each size make a pack: {"9": 1, "11": 4, "15": 1}
  mix jsonb not null check (jsonb_typeof(mix) = 'object' and mix <> '{}'),
  price_cents integer not null check (price_cents between 50 and 10000),
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  position integer not null default 0,
  -- Off until someone decides otherwise.
  on_sale boolean not null default false
);

create table public.pack_puzzles (
  id text primary key,
  pool text not null references public.pack_pools (key),
  size integer not null,
  -- The words it teaches, for picking packs with the most new ones.
  words text[] not null,
  -- The puzzle, and what the app needs to know about its words.
  data jsonb not null,
  -- Taken out of the draw. Whoever has it keeps it.
  retired boolean not null default false
);
create index pack_puzzles_pool on public.pack_puzzles (pool, size);

create table public.pack_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  pool text not null references public.pack_pools (key),
  puzzles text[] not null,
  -- Who took the money and their name for the payment. One payment, one pack,
  -- however many times we are told about it.
  provider text not null,
  ref text not null,
  paid_cents integer,
  currency text,
  bought_at timestamptz not null default now(),
  refunded_at timestamptz,
  unique (provider, ref)
);
create index pack_purchases_user on public.pack_purchases (user_id);

alter table public.pack_pools enable row level security;
alter table public.pack_puzzles enable row level security;
alter table public.pack_purchases enable row level security;
revoke all on public.pack_pools, public.pack_puzzles, public.pack_purchases from public, anon, authenticated;
grant select, insert, update, delete on public.pack_pools, public.pack_puzzles to service_role;
grant select on public.pack_purchases to service_role;

-- ── For the server only ──────────────────────────────────────────────────────

-- Puzzles of a pool this player was never given. One they were refunded for still
-- counts as given: they have seen it.
create function public.packs_unseen(p_user uuid, p_pool text)
returns table (id text, size integer, words text[])
language sql stable security definer set search_path = '' as $$
  select z.id, z.size, z.words from public.pack_puzzles z
  where z.pool = p_pool and not z.retired and not exists (
    select 1 from public.pack_purchases b where b.user_id = p_user and z.id = any (b.puzzles));
$$;

-- How many more packs of a pool this player could get. Never sell one that can't be
-- filled.
create function public.packs_left(p_user uuid, p_pool text)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(min(coalesce(have.n, 0) / m.value::integer), 0)::integer
  from public.pack_pools p
  cross join lateral jsonb_each_text(p.mix) m
  left join (select size, count(*) n from public.packs_unseen(p_user, p_pool) group by size) have
    on have.size = m.key::integer
  where p.key = p_pool;
$$;

-- A pack at random, with the same number of each size every time. Of a few such
-- hands it is the one with the most words new to this player. That helps, but isn't
-- a promise. In the order to play: the big ones spread out, each after some smaller.
create function public.deal_pack(p_user uuid, p_pool text)
returns text[] language plpgsql volatile security definer set search_path = '' as $$
declare
  known text[];
  hand text[];
  best text[];
  fresh integer;
  most integer := -1;
begin
  if public.packs_left(p_user, p_pool) < 1 then
    return null;
  end if;
  select coalesce(array_agg(w ->> 'word'), '{}') into known
  from public.progress g
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(g.data -> 'collectedWords') = 'array' then g.data -> 'collectedWords' else '[]' end) w
  where g.user_id = p_user;

  for i in 1..4 loop
    select array_agg(s.id) into hand
    from public.pack_pools p
    cross join lateral jsonb_each_text(p.mix) m
    cross join lateral (
      select u.id from public.packs_unseen(p_user, p_pool) u
      where u.size = m.key::integer order by random() limit m.value::integer) s
    where p.key = p_pool;
    select count(distinct w) into fresh
    from public.pack_puzzles z cross join lateral unnest(z.words) w
    where z.id = any (hand) and w <> all (known);
    if fresh > most then
      most := fresh;
      best := hand;
    end if;
  end loop;

  return (
    with sizes as (
      select m.key::integer size, m.value::integer n,
             (row_number() over (order by m.key::integer) - 1)::numeric
               / greatest(1, count(*) over () - 1) late
      from public.pack_pools p cross join lateral jsonb_each_text(p.mix) m where p.key = p_pool)
    select array_agg(t.id order by t.place, t.size desc) from (
      select z.id, z.size,
             (row_number() over (partition by z.size order by array_position(best, z.id)) - 1 + s.late) / s.n as place
      from public.pack_puzzles z join sizes s using (size) where z.id = any (best)) t);
end $$;

-- Hands over a pack that has been paid for. Says 'given', 'again' for a payment we
-- have heard of before, or 'none left', in which case the money has to go back.
create function public.grant_pack(
  p_user uuid, p_pool text, p_provider text, p_ref text, p_cents integer default null, p_currency text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  hand text[];
begin
  -- One at a time for each player: two payments at once must not share puzzles.
  perform pg_advisory_xact_lock(hashtextextended('packs ' || p_user::text, 0));
  if exists (select 1 from public.pack_purchases where provider = p_provider and ref = p_ref) then
    return 'again';
  end if;
  -- They may have deleted their account on the way back from paying.
  if not exists (select 1 from auth.users where id = p_user) then
    return 'none left';
  end if;
  hand := public.deal_pack(p_user, p_pool);
  if hand is null then
    return 'none left';
  end if;
  insert into public.pack_purchases (user_id, pool, puzzles, provider, ref, paid_cents, currency)
  values (p_user, p_pool, hand, p_provider, p_ref, p_cents, p_currency);
  return 'given';
end $$;

-- Takes back a pack whose money went back. True if there was one to take.
create function public.revoke_pack(p_provider text, p_ref text)
returns boolean language sql security definer set search_path = '' as $$
  with gone as (
    update public.pack_purchases set refunded_at = coalesce(refunded_at, now())
    where provider = p_provider and ref = p_ref returning 1)
  select exists (select 1 from gone);
$$;

-- ── For players ──────────────────────────────────────────────────────────────

-- What is for sale, and how many of each this player could still get. Anyone may look.
create function public.pack_shop()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', key, 'name', name, 'mix', mix, 'cents', price_cents, 'currency', currency,
    'left', public.packs_left(auth.uid(), key)) order by position, key), '[]')
  from public.pack_pools where on_sale;
$$;

-- The packs of whoever is asking, first to last.
create function public.my_packs()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'pool', b.pool, 'name', p.name, 'ids', b.puzzles, 'at', b.bought_at) order by b.bought_at, b.id), '[]')
  from public.pack_purchases b join public.pack_pools p on p.key = b.pool
  where b.user_id = auth.uid() and b.refunded_at is null;
$$;

-- Puzzles from those packs, and never from any other: asking for one that isn't
-- theirs gets nothing, not even word that it exists.
create function public.my_pack_puzzles(p_ids text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(z.id, z.data), '{}')
  from public.pack_puzzles z
  where z.id = any (p_ids) and exists (
    select 1 from public.pack_purchases b
    where b.user_id = auth.uid() and b.refunded_at is null and z.id = any (b.puzzles));
$$;

-- Supabase lets everyone call a new function unless told otherwise.
revoke all on function
  public.packs_unseen(uuid, text), public.packs_left(uuid, text), public.deal_pack(uuid, text),
  public.grant_pack(uuid, text, text, text, integer, text), public.revoke_pack(text, text),
  public.pack_shop(), public.my_packs(), public.my_pack_puzzles(text[])
  from public, anon, authenticated;
grant execute on function
  public.packs_left(uuid, text), public.grant_pack(uuid, text, text, text, integer, text),
  public.revoke_pack(text, text) to service_role;
grant execute on function public.pack_shop() to anon, authenticated;
grant execute on function public.my_packs(), public.my_pack_puzzles(text[]) to authenticated;
