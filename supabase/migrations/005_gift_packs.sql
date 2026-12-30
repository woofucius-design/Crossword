-- One free pack for every player, of the kind they choose, while it lasts: a thank-you to
-- people who test the app before anything is sold. Run after 003_packs.sql.
--
-- `gift` says which kinds they can choose from. It has nothing to do with `on_sale`: a
-- pack can be given away without being for sale. Nobody loses a gift when it is turned off.

alter table public.pack_pools add column gift boolean not null default false;

-- The kind this player took, or null while they still have it to take.
create function public.gift_kind(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select pool from public.pack_purchases where user_id = p_user and provider = 'gift' order by bought_at limit 1;
$$;

-- What is for sale or free, and how many of each this player could still get. Anyone may
-- look. `gift` is open until they have chosen, and then taken on the one they chose.
create or replace function public.pack_shop()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', p.key, 'name', p.name, 'mix', p.mix, 'cents', p.price_cents, 'currency', p.currency,
    'left', public.packs_left(auth.uid(), p.key), 'sale', p.on_sale,
    'gift', case when me.kind = p.key then 'taken' when me.kind is null and p.gift then 'open' end)
    order by p.position, p.key), '[]')
  from public.pack_pools p cross join (select public.gift_kind(auth.uid()) as kind) me
  where p.on_sale or p.gift;
$$;

-- Takes it. The same dealing as a paid pack, and the same "one payment, one pack": here the
-- player is the payment, so there is one whatever they ask for and however often. Says
-- 'given', 'again' for the one they have, 'taken' for any other, 'none left', or 'off'.
create or replace function public.claim_gift_pack(p_pool text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  said text;
begin
  if me is null or not exists (select 1 from public.pack_pools where key = p_pool and gift) then
    return 'off';
  end if;
  if public.gift_kind(me) is null then
    said := public.grant_pack(me, p_pool, 'gift', me::text, 0);
    if said <> 'again' then
      return said;
    end if;
  end if;
  return case when public.gift_kind(me) = p_pool then 'again' else 'taken' end;
end $$;

-- From an earlier version of this file.
drop function if exists public.gift_taken(uuid, text);

revoke all on function public.gift_kind(uuid), public.claim_gift_pack(text), public.pack_shop()
  from public, anon, authenticated;
grant execute on function public.pack_shop() to anon, authenticated;
grant execute on function public.claim_gift_pack(text) to authenticated;
