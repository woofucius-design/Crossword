-- Packs go from 12 puzzles to 6, after gifts.sql has given one of 12 away.
\set ON_ERROR_STOP on
\set QUIET on
\ir ../migrations/006_packs_of_six.sql
select t.ok('every kind is six puzzles for 1.99', (select bool_and(mix = '{"9": 1, "11": 4, "15": 1}' and price_cents = 199) from public.pack_pools));
select t.ok('and nothing went on sale or became free by it', (select array_agg(key order by key) filter (where on_sale) = '{hard,medium}' and not bool_or(gift) from public.pack_pools));
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
set role authenticated;
select t.ok('a pack of twelve stays twelve', jsonb_array_length(public.my_packs() -> 0 -> 'ids') = 12);
reset role;
update public.pack_pools set gift = true where key = 'hard';
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d2';
set role authenticated;
select t.ok('someone new takes theirs', public.claim_gift_pack('hard') = 'given');
select t.ok('and has six in it', jsonb_array_length(public.my_packs() -> 0 -> 'ids') = 6);
select t.ok('with one more like it left', (select (p ->> 'left')::int = 1 from jsonb_array_elements(public.pack_shop()) p where p ->> 'key' = 'hard'));
reset role;
select t.ok('a small one first and the big one last', (
  select array_agg(z.size order by array_position(b.puzzles, z.id)) = '{9,11,11,11,11,15}'
  from public.pack_purchases b join public.pack_puzzles z on z.id = any (b.puzzles) where b.user_id = '00000000-0000-0000-0000-0000000000d2'));
select t.ok('and buys another', public.grant_pack('00000000-0000-0000-0000-0000000000d2', 'hard', 'stripe', 'pi_six', 199, 'usd') = 'given');
select t.ok('so that is twelve different ones', (select count(*) = 12 and count(distinct z) = 12 from public.pack_purchases b, unnest(b.puzzles) z where b.user_id = '00000000-0000-0000-0000-0000000000d2'));
update public.pack_pools set mix = '{"11": 5}', price_cents = 250 where key = 'easy';
\ir ../migrations/006_packs_of_six.sql
select t.ok('run again it leaves a changed kind alone', (select mix = '{"11": 5}' and price_cents = 250 from public.pack_pools where key = 'easy'));
