-- Runs after packs.sql, which has the helpers.
\set ON_ERROR_STOP on
set role anon;
select public.submit_feedback('00000000-0000-0000-0000-0000000000f1', '{"text": "hi"}');
select public.submit_feedback('00000000-0000-0000-0000-0000000000f1', '{"text": "again"}');
select t.refused('a visitor cannot read feedback', 'select * from public.feedback');
select t.refused('nor change it', 'delete from public.feedback');
reset role;
select t.ok('feedback sent twice is kept once', (select count(*) = 1 and min(data ->> 'text') = 'hi' from public.feedback));
create function t.fails(what text, run text) returns void language plpgsql as $$
begin
  begin execute run; exception when raise_exception then raise notice 'ok  %', what; return; end;
  raise exception 'FAILED: % (it was allowed)', what;
end $$;
select t.fails('not a book', $q$select public.submit_feedback(gen_random_uuid(), jsonb_build_object('text', repeat('x', 13000)))$q$);
select t.fails('nor a list', $q$select public.submit_feedback(gen_random_uuid(), '[]')$q$);
insert into public.feedback select gen_random_uuid(), '{}' from generate_series(1, 299);
select t.fails('nor a flood', $q$select public.submit_feedback(gen_random_uuid(), '{}')$q$);
