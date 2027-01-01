-- Packs of 6 for $1.99, where they were 12 for $2.99. Run after 005_gift_packs.sql.
--
-- Free packs and paid ones alike. A pack somebody already has keeps all twelve: what is in
-- it was written down when they got it. Safe to run more than once, and leaves alone any
-- kind whose size has been changed since.
update public.pack_pools set mix = '{"9": 1, "11": 4, "15": 1}', price_cents = 199
where mix = '{"9": 2, "11": 8, "15": 2}';
