-- The free pack of each kind, after packs.sql has tried the shop itself.
\set ON_ERROR_STOP on
\set QUIET on
insert into auth.users values ('00000000-0000-0000-0000-0000000000d1', 'd@x'), ('00000000-0000-0000-0000-0000000000d2', 'e@x');
-- Easy is free and not for sale, Medium both, Hard only for sale.
update public.pack_pools set gift = key in ('easy', 'medium');

set request.jwt.claim.sub = '';
set role anon;
select t.ok('a visitor sees what is free', (select array_agg(p ->> 'key') from jsonb_array_elements(public.pack_shop()) p where p ->> 'gift' = 'open') = '{easy,medium}');
select t.ok('and what is for sale', (select array_agg(p ->> 'key') from jsonb_array_elements(public.pack_shop()) p where (p ->> 'sale')::boolean) = '{medium,hard}');
select t.refused('but has to log in to take it', $$select public.claim_gift_pack('easy')$$);
select t.refused('and cannot ask who took one', $$select public.gift_taken('00000000-0000-0000-0000-0000000000d1', 'easy')$$);
reset role;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
set role authenticated;
select t.ok('a player takes a free pack', public.claim_gift_pack('easy') = 'given');
select t.ok('and has it', jsonb_array_length(public.my_packs()) = 1);
select t.ok('with its twelve puzzles', (select count(*) = 12 from jsonb_object_keys(public.my_pack_puzzles(
  array(select jsonb_array_elements_text(public.my_packs() -> 0 -> 'ids'))))));
select t.ok('only once', public.claim_gift_pack('easy') = 'again');
select t.ok('and still has one', jsonb_array_length(public.my_packs()) = 1);
select t.ok('which the shop then says', public.pack_shop() -> 0 @> '{"key": "easy", "gift": "taken"}');
select t.ok('and one of another kind', public.claim_gift_pack('medium') = 'given');
select t.ok('so has two', jsonb_array_length(public.my_packs()) = 2);
select t.ok('but not of one that is only sold', public.claim_gift_pack('hard') = 'off' and public.claim_gift_pack('nope') = 'off'
  and jsonb_array_length(public.my_packs()) = 2);
select t.refused('a player still cannot grant packs', $q$select public.grant_pack('00000000-0000-0000-0000-0000000000d1', 'hard', 'gift', 'z')$q$);
reset role;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d2';
set role authenticated;
select t.ok('someone else still has theirs to take', public.pack_shop() -> 0 @> '{"key": "easy", "gift": "open"}' and public.my_packs() = '[]');
reset role;

-- Over: no new ones, and nobody loses theirs.
update public.pack_pools set gift = false;
set role authenticated;
select t.ok('when it is over nobody new gets one', public.claim_gift_pack('easy') = 'off');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select t.ok('and those who did keep it', jsonb_array_length(public.my_packs()) = 2 and public.claim_gift_pack('easy') = 'off');
reset role;
