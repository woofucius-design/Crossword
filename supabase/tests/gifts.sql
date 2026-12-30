-- The one free pack, after packs.sql has tried the shop itself.
\set ON_ERROR_STOP on
\set QUIET on
insert into auth.users values ('00000000-0000-0000-0000-0000000000d1', 'd@x'), ('00000000-0000-0000-0000-0000000000d2', 'e@x');
-- Easy is free and not for sale, Medium both, Hard only for sale.
update public.pack_pools set gift = key in ('easy', 'medium');

set request.jwt.claim.sub = '';
set role anon;
select t.ok('a visitor sees what they could choose', (select array_agg(p ->> 'key') from jsonb_array_elements(public.pack_shop()) p where p ->> 'gift' = 'open') = '{easy,medium}');
select t.ok('and what is for sale', (select array_agg(p ->> 'key') from jsonb_array_elements(public.pack_shop()) p where (p ->> 'sale')::boolean) = '{medium,hard}');
select t.refused('but has to log in to take it', $$select public.claim_gift_pack('easy')$$);
select t.refused('and cannot ask who took one', $$select public.gift_kind('00000000-0000-0000-0000-0000000000d1')$$);
reset role;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
set role authenticated;
select t.ok('not one that is only sold', public.claim_gift_pack('hard') = 'off' and public.claim_gift_pack('nope') = 'off');
select t.ok('which uses nothing up', public.pack_shop() -> 0 @> '{"key": "easy", "gift": "open"}');
select t.ok('a player takes the one they choose', public.claim_gift_pack('medium') = 'given');
select t.ok('and has it', jsonb_array_length(public.my_packs()) = 1 and public.my_packs() -> 0 @> '{"pool": "medium"}');
select t.ok('with its twelve puzzles', (select count(*) = 12 from jsonb_object_keys(public.my_pack_puzzles(
  array(select jsonb_array_elements_text(public.my_packs() -> 0 -> 'ids'))))));
select t.ok('asked again it is the same one', public.claim_gift_pack('medium') = 'again');
select t.ok('and there is no second, of any other kind', public.claim_gift_pack('easy') = 'taken');
select t.ok('so there is still one', jsonb_array_length(public.my_packs()) = 1);
select t.ok('the shop says which, and offers no more', (select jsonb_object_agg(p ->> 'key', p -> 'gift') from jsonb_array_elements(public.pack_shop()) p) = '{"easy": null, "medium": "taken", "hard": null}');
select t.refused('a player still cannot grant packs', $q$select public.grant_pack('00000000-0000-0000-0000-0000000000d1', 'hard', 'gift', 'z')$q$);
reset role;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d2';
set role authenticated;
select t.ok('someone else still has theirs to choose', public.pack_shop() -> 0 @> '{"key": "easy", "gift": "open"}' and public.my_packs() = '[]');
reset role;
select t.ok('and we can see who chose what, and when', (select array_agg(pool) from public.pack_purchases where provider = 'gift' and bought_at is not null) = '{medium}');

-- Over: no new ones, and nobody loses theirs.
update public.pack_pools set gift = false;
set role authenticated;
select t.ok('when it is over nobody new gets one', public.claim_gift_pack('easy') = 'off');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select t.ok('and those who did keep it', jsonb_array_length(public.my_packs()) = 1);
reset role;
