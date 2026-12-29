-- One free pack of each kind for every player, while it lasts: a thank-you to people
-- who test the app before anything is sold. Run after 003_packs.sql.
--
-- Turn a kind on or off with `gift`. It has nothing to do with `on_sale`: a pack can be
-- given away without being for sale. Nobody loses a gift when it is turned off.

alter table public.pack_pools add column gift boolean not null default false;

-- Whether this player already took the free one.
create function public.gift_taken(p_user uuid, p_pool text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_purchases
    where provider = 'gift' and ref = p_user::text || ':' || p_pool);
$$;

-- What is for sale or free, and how many of each this player could still get. Anyone may look.
create or replace function public.pack_shop()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', key, 'name', name, 'mix', mix, 'cents', price_cents, 'currency', currency,
    'left', public.packs_left(auth.uid(), key), 'sale', on_sale,
    'gift', case when auth.uid() is not null and public.gift_taken(auth.uid(), key) then 'taken'
                 when gift then 'open' end) order by position, key), '[]')
  from public.pack_pools where on_sale or gift;
$$;

-- Takes the free pack of one kind. The same dealing as a paid one, and the same "one
-- payment, one pack": here the player and the kind of pack are the payment. Says 'given',
-- 'again', 'none left', or 'off' when there is no gift.
create function public.claim_gift_pack(p_pool text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.pack_pools where key = p_pool and gift) then
    return 'off';
  end if;
  return public.grant_pack(me, p_pool, 'gift', me::text || ':' || p_pool, 0);
end $$;

revoke all on function public.gift_taken(uuid, text), public.claim_gift_pack(text), public.pack_shop()
  from public, anon, authenticated;
grant execute on function public.pack_shop() to anon, authenticated;
grant execute on function public.claim_gift_pack(text) to authenticated;
