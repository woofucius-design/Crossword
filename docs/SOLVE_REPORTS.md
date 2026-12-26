# Solve reports from testers

Players are asked once, after a solve, whether they'll share how they solve. If
they say yes, each puzzle they play sends a report: every letter in order with
the pauses, the clues they stopped on, hints, and whether they finished. No name,
email or location. The app can add and delete reports but never read them.

Until this is set up, nobody is asked and nothing is sent.

## Set up (about ten minutes)

1. Create a project at supabase.com. The free plan is enough. It pauses after
   about a week without use.
2. **SQL Editor:** paste all of `supabase/migrations/002_solve_reports.sql`, Run.
3. In GitHub, **Settings > Secrets and variables > Actions > Variables**, add
   `SUPABASE_URL` (Project URL) and `SUPABASE_ANON_KEY` (the `anon` or
   publishable key), both from Supabase's project settings. Both are public.
   Never use the `service_role` or secret key.
4. Run **Deploy website**.

Login stays hidden until there is also a `LOGIN` variable set to `on`.

## Read them

In Supabase's SQL Editor, run this and export the result as JSON:

```sql
select left(player::text, 6) as player, data from solve_reports order by updated_at;
```

Then `python3 scripts/read_solves.py FILE.json`, or give the file to Claude.

## Before inviting anyone

- Ask a parent's okay for anyone under 18, and leave out under-13s.
- A tester's code is in Profile, if they want to say which solves are theirs.
- When the test is over: `delete from solve_reports;`
