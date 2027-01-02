# Turning on login

Login is built and stays invisible until these steps are done. Players never
need an account; it saves progress and combines it across devices.

Allow about an hour. You need your own domain first: Google login is tied to
the website's address, and email providers only send from a domain you own.

## 1. Supabase (accounts and saved progress)

1. Create a project at supabase.com. The free plan is fine for testing, but it
   pauses after a quiet week, so use the paid one from launch.
2. **SQL Editor:** paste all of `supabase/migrations/001_accounts.sql`, Run.
3. **Authentication > URL Configuration:**
   - Site URL: `https://dexword.com`
   - Redirect URLs: `https://dexword.com/account`
     (with the sub-path if there is one, such as `/Crossword/account`)

4. **Authentication > Audit Logs:** turn off writing audit logs to the database.
   They keep email addresses even after an account is deleted.

## 2. Email codes

Supabase's built-in email is for testing: it only writes to your own team, a
couple of times an hour.

1. Open an account with an email service (Resend, Brevo, Postmark...) and
   verify your domain there.
2. **Authentication > Emails > SMTP Settings:** turn on custom SMTP and enter
   its details. Turn link tracking off at the email service.
3. **Authentication > Emails > Templates:** in both **Confirm signup** and
   **Magic Link**, replace the link with the code. For example:

   Subject: `Your Dexword code`
   Body: `<p>Your code is <strong>{{ .Token }}</strong></p><p>If you didn't ask for it, ignore this email.</p>`

   Both matter. New players get the first, returning ones the second.
4. **Authentication > Rate Limits:** raise the emails per hour before any big
   announcement.

## 3. Google

1. In the Google Cloud console, create a project and open **Google Auth
   Platform**. Fill in Branding (name, support email, your site, privacy
   policy address). Audience: External.
2. **Clients > Create client**, type Web application:
   - Authorized JavaScript origins: `https://dexword.com`
   - Authorized redirect URIs: the callback address shown on Supabase's Google
     provider page (`https://<project>.supabase.co/auth/v1/callback`)
3. In Supabase, **Authentication > Sign In / Providers > Google**: turn it on
   and paste the client ID and secret. The secret goes only there, never into
   this repository.
4. Back in Google, **Audience > Publish app**. Until then only test users you
   list can log in.

Until Google verifies your branding, its login page shows the Supabase
project's address instead of Dexword. Verification takes a few days.

## 4. Connect the website

In GitHub: **Settings > Secrets and variables > Actions > Variables**, add:

| Variable | Value (Supabase > Project Settings > API) |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | the `anon` / publishable key |
| `LOGIN` | `email` for codes by email alone, `on` for Google as well |

They are meant to be public; the database rules are what protect players. The
**service_role** / secret key is not, and is never needed here.

Then run **Deploy website** again.

## 5. Try it

- Log in with an email code, then with Google using the same address. It
  should be one account.
- Solve something in one browser, open another, and check it arrives.
- Delete the account from Profile > Account, and confirm it is gone from
  Supabase under Authentication > Users.

## What to know

- **Phones:** the apps have login by email code, with the same settings (see
  `PLAY_LAUNCH.md`, step 2). Google's button is for the website only.
- **The same account on two devices:** words, solves and streaks add up, and an
  unfinished puzzle carries on from wherever it was played last.
- **Under 13:** the age question comes before login, and younger players keep
  the no-account version. Have a lawyer confirm this approach, and the rules
  where your players live; some countries set the age higher.
- **Store forms and privacy policy:** with login on, "no data collected" is no
  longer the right answer. The in-app privacy screen changes by itself; the
  public policy and any store forms are yours to update.
