-- Every rule of the pack shop, tried as each kind of caller. Stops at the first
-- broken one.
\set ON_ERROR_STOP on
\set QUIET on
create schema t;
grant usage on schema t to anon, authenticated, service_role;
create function t.ok(what text, yes boolean) returns void language plpgsql as $$
begin
  if yes is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok  %', what;
end $$;
-- Runs something that must be refused.
create function t.refused(what text, run text) returns void language plpgsql as $$
begin
  begin
    execute run;
  exception when insufficient_privilege then
    raise notice 'ok  %', what;
    return;
  end;
  raise exception 'FAILED: % (it was allowed)', what;
end $$;
grant execute on all functions in schema t to anon, authenticated, service_role;

insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'a@x'), ('00000000-0000-0000-0000-00000000000b', 'b@x');

-- Three packs' worth of Medium, one of Hard, and none of Easy for sale.
set role service_role;
insert into public.pack_pools (key, name, mix, price_cents, position, on_sale) values
  ('hard', 'Hard', '{"9": 2, "11": 8, "15": 2}', 299, 3, true),
  ('medium', 'Medium', '{"9": 2, "11": 8, "15": 2}', 299, 2, true),
  ('easy', 'Easy', '{"9": 2, "11": 8, "15": 2}', 299, 1, false);
insert into public.pack_puzzles (id, pool, size, words, data)
select k || '-' || row_number() over (partition by k order by size, i), k, size,
       array['W' || i, 'X' || i], jsonb_build_object('secret', k || size || i)
from (values ('medium', 3), ('hard', 1), ('easy', 1)) p (k, packs)
cross join (values (9, 2), (11, 8), (15, 2)) m (size, n)
cross join lateral generate_series(1, m.n * p.packs) i;
reset role;

-- Nobody reaches the tables or the server's functions.
create function t.locked(who text) returns void language plpgsql as $$
begin
  perform t.refused(who || ' cannot read puzzles', 'select * from public.pack_puzzles');
  perform t.refused(who || ' cannot read purchases', 'select * from public.pack_purchases');
  perform t.refused(who || ' cannot add a purchase', $q$insert into public.pack_purchases (user_id, pool, puzzles, provider, ref)
    values ('00000000-0000-0000-0000-00000000000a', 'medium', '{medium-1}', 'x', 'y')$q$);
  perform t.refused(who || ' cannot change a price', 'update public.pack_pools set price_cents = 50');
  perform t.refused(who || ' cannot grant a pack', $q$select public.grant_pack('00000000-0000-0000-0000-00000000000a', 'medium', 'x', 'y')$q$);
  perform t.refused(who || ' cannot deal one', $q$select public.deal_pack('00000000-0000-0000-0000-00000000000a', 'medium')$q$);
  perform t.refused(who || ' cannot revoke one', $q$select public.revoke_pack('x', 'y')$q$);
  perform t.refused(who || ' cannot list unseen puzzles', $q$select public.packs_unseen(null, 'medium')$q$);
end $$;
grant execute on function t.locked(text) to anon, authenticated;
set role anon;
select t.locked('a visitor');
select t.ok('a visitor sees what is for sale, in order', (select array_agg(p ->> 'key') from jsonb_array_elements(public.pack_shop()) p) = '{medium,hard}');
select t.ok('with its price and how many are left', public.pack_shop() -> 0 @> '{"cents": 299, "left": 3}');
select t.refused('a visitor has no packs', 'select public.my_packs()');
select t.refused('nor puzzles', $$select public.my_pack_puzzles('{medium-1}')$$);
reset role;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select t.locked('a player');
select t.ok('a new player owns nothing', public.my_packs() = '[]');
reset role;

-- A knows W1 to W16 of the 24 at 11×11, so a good hand leans to the rest.
insert into public.progress (user_id, data) values ('00000000-0000-0000-0000-00000000000a',
  (select jsonb_build_object('collectedWords', jsonb_agg(jsonb_build_object('word', 'W' || i))) from generate_series(1, 16) i));
set role service_role;
select t.ok('a payment gives a pack', public.grant_pack('00000000-0000-0000-0000-00000000000a', 'medium', 'stripe', 'pi_1', 299, 'usd') = 'given');
select t.ok('told twice, it gives one', public.grant_pack('00000000-0000-0000-0000-00000000000a', 'medium', 'stripe', 'pi_1', 299, 'usd') = 'again');
select t.ok('one purchase is on record', (select count(*) = 1 from public.pack_purchases));
select t.ok('twelve different puzzles, two, eight and two', (
  select count(distinct z.id) = 12 and count(*) filter (where size = 9) = 2 and count(*) filter (where size = 15) = 2
  from public.pack_purchases b join public.pack_puzzles z on z.id = any (b.puzzles)));
select t.ok('easiest size first, a big one last', (
  select array_agg(z.size order by array_position(b.puzzles, z.id)) = '{9,11,11,11,11,15,9,11,11,11,11,15}'
  from public.pack_purchases b join public.pack_puzzles z on z.id = any (b.puzzles)));
reset role;

set role authenticated;
select t.ok('the player sees their pack', jsonb_array_length(public.my_packs() -> 0 -> 'ids') = 12);
select t.ok('and gets its puzzles', (select count(*) = 12 from jsonb_object_keys(public.my_pack_puzzles(
  array(select jsonb_array_elements_text(public.my_packs() -> 0 -> 'ids'))))));
select t.ok('but asking for all of them gets only theirs', (select count(*) = 12 from jsonb_object_keys(
  public.my_pack_puzzles(array(select 'medium-' || i from generate_series(1, 36) i)))));
select t.ok('fewer are left for them', public.pack_shop() -> 0 @> '{"left": 2}');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select t.ok('someone else sees none of it', public.my_packs() = '[]' and public.my_pack_puzzles(
  array(select 'medium-' || i from generate_series(1, 36) i)) = '{}' and public.pack_shop() -> 0 @> '{"left": 3}');
reset role;

set role service_role;
select t.ok('a second and third pack', public.grant_pack('00000000-0000-0000-0000-00000000000a', 'medium', 'stripe', 'pi_2') = 'given'
  and public.grant_pack('00000000-0000-0000-0000-00000000000a', 'medium', 'stripe', 'pi_3') = 'given');
select t.ok('never repeat a puzzle', (select count(*) = 36 and count(distinct z) = 36 from public.pack_purchases, unnest(puzzles) z));
select t.ok('a fourth cannot be filled, and says so', public.grant_pack('00000000-0000-0000-0000-00000000000a', 'medium', 'stripe', 'pi_4') = 'none left'
  and (select count(*) = 3 from public.pack_purchases));
select t.ok('nor one for an account that is gone', public.grant_pack('00000000-0000-0000-0000-00000000000c', 'medium', 'stripe', 'pi_5') = 'none left');
select t.ok('nor from a pool there isn''t', public.grant_pack('00000000-0000-0000-0000-00000000000b', 'nope', 'stripe', 'pi_6') = 'none left');
select t.ok('a refund takes a pack back', public.revoke_pack('stripe', 'pi_2') and not public.revoke_pack('stripe', 'pi_99'));
reset role;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select t.ok('it is gone from their packs, and its puzzles with it', jsonb_array_length(public.my_packs()) = 2
  and (select count(*) = 24 from jsonb_object_keys(public.my_pack_puzzles(array(select 'medium-' || i from generate_series(1, 36) i)))));
select t.ok('and does not come round again', public.pack_shop() -> 0 @> '{"left": 0}');
reset role;

-- A retired puzzle leaves the draw and stays with its owner.
set role service_role;
update public.pack_puzzles set retired = true where id = 'hard-1';
select t.ok('a pool short of one puzzle sells no pack', public.packs_left('00000000-0000-0000-0000-00000000000b', 'hard') = 0);
update public.pack_puzzles set retired = false where id = 'hard-1';
update public.pack_puzzles set retired = true where pool = 'medium';
reset role;
set role authenticated;
select t.ok('retired puzzles stay with those who have them', (select count(*) = 24 from jsonb_object_keys(
  public.my_pack_puzzles(array(select 'medium-' || i from generate_series(1, 36) i)))));
reset role;
update public.pack_puzzles set retired = false where pool = 'medium';

-- B knows the first 16 of the 24 words at 11×11. A blind deal of 8 has 2.67 of the
-- other 8 on average, and the best of four hands about 4.
insert into public.progress (user_id, data) values ('00000000-0000-0000-0000-00000000000b',
  (select jsonb_build_object('collectedWords', jsonb_agg(jsonb_build_object('word', x || i))) from generate_series(1, 16) i, unnest('{W,X}'::text[]) x));
select t.ok('hands lean to words the player does not have', avg(n) > 3.3) from (
  select (select count(*) from public.pack_puzzles z where z.id = any (h) and z.size = 11 and substr(z.words[1], 2)::int > 16) n
  from (select public.deal_pack('00000000-0000-0000-0000-00000000000b', 'medium') h from generate_series(1, 200)) q) r;

delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select t.ok('deleting an account deletes its purchases', (select count(*) = 0 from public.pack_purchases));
select t.ok('and leaves the puzzles', (select count(*) = 60 from public.pack_puzzles));
