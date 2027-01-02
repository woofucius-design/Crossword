# Selling packs and launching on Google Play

What the rules were when last looked up (January 2, 2027), what is done, and what is left. Look the
rules up again before a release: Google moves them every year.

## Rules

| Rule | What it means here |
|---|---|
| New apps target Android 16 (level 36) | Done: Expo 58 |
| Works with 16 KB memory pages | Needs Expo 53 or newer. Done; check the finished file in Play Console |
| Play Billing version 8 or newer | Done: version 9.1, allowed until August 2028. Updates to `expo-iap` are by hand, its version is pinned |
| New **personal** developer accounts: 12 testers opted in for 14 days in a row before going public | Owner. Business accounts are exempt |
| Packs sold inside the Android app go through Play Billing. In the US other ways are allowed, for a fee | Use Play Billing |
| A pack bought elsewhere may be used in the app after logging in | Packs belong to the account, so this works by itself |
| Texas and other states: apps use the age group the store gives them | Open: see the end of `APPLE_LAUNCH.md` |
| An app with accounts lets people delete theirs, in the app and from a web page | Done: Profile > Account, and `/delete-account` on the website |

## Fees on a $1.99 pack

- Google Play (US): 10% service fee plus 5% billing fee, about $0.30.
- App Store: 15% in the Small Business Program, which has to be applied for, about $0.30.
- Stripe on the website: 2.9% plus $0.30, about $0.36. Sales tax is ours to handle.

The website becomes the cheaper one above about $2.50, so it suits a bundle, not a single pack.

**Decided:** packs go on sale in the Android app first. The website's shop stays off until later.

## How buying works

1. The app asks Google Play what each pack costs in the player's country, and shows only packs that are
   both on sale in our database and active in Play Console.
2. Google takes the payment and gives the app a token. The app sends it to `play-purchase`
   (`supabase/functions/_shared/play.ts`).
3. That function asks Google whether the token is real and paid, gives the pack to the account it was
   bought for, then tells Google it is used up, so the same kind can be bought again.
4. If any of that fails, the app tries again each time it is opened. Google returns the money by itself
   after three days if it never works.
5. Refunds: each sale also reads Google's list of the last 30 days of refunds, and takes those packs
   back. With no sale in 30 days after a refund, that pack stays.

## What is left, in order

**Owner** marks what only the owner can do. Keys go straight into Supabase or Expo, never into a chat or
this repository.

1. **Owner: a person or a company?** Decide before opening accounts. Google Play shows the legal name and,
   once an app sells anything, the **full address** of whoever owns the account. A company with its own
   address keeps a home address out of it, and is exempt from the 12 testers; it costs money to set up and
   needs a D-U-N-S number.
   **Accounts.** Open a Google Play developer account (personal: one-time $25, and the 12 testers
   for 14 days) and a merchant account for payments. Open an account at expo.dev for the builds.
2. **Owner: settings for the app.** The website's settings are in GitHub; the app's are at expo.dev, for
   both the `preview` and the `production` environment. All of them are public values, as on the website.

   | Name | Value |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | as in GitHub, without `EXPO_PUBLIC_` |
   | `EXPO_PUBLIC_LOGIN` | `email` |
   | `EXPO_PUBLIC_SHOP` | `on` |
   | `EXPO_PUBLIC_SHARE_URL` | `https://dexword.com` |
   | `EXPO_PUBLIC_CONTACT` | the address players can write to. Also `CONTACT` in GitHub |

3. **First build on a real phone.** The project is `dexword/dexword` at expo.dev, and `app.json` names it.
   Connect this repository on the project's GitHub page, then start a build: Android, profile `preview`.
   The signing key is made by itself the first time. From a computer it is
   `eas build --profile preview --platform android`.
   It gives a file to install. Go through the list in `MOBILE.md`; buying doesn't work in this one.
4. **Owner: the app in Play Console.** Create it as `com.dexword.app`, fill in the forms from
   `STORE_LISTING.md`, and upload `eas build --profile production --platform android` to internal testing.
5. **Owner: products.** Monetize > Products > One-time products. The product id is the pack's key in our
   database: `easypack`, `mediumpack`, and so on. $1.99. Activate each.
6. **Owner: let our server look up purchases.** In Google Cloud, switch on the *Google Play Android
   Developer API* and make a service account with a JSON key. In Play Console > Users and permissions,
   invite its address with *View financial data* and *Manage orders and subscriptions*, for this app.
   It can take a day to start working. Then:

   ```
   supabase secrets set PLAY_SERVICE_ACCOUNT="$(cat key.json)"
   supabase functions deploy play-purchase
   ```

7. **The database**: steps 1, 2 and 4 of `SHOP_SETUP.md` (tables, puzzles, `on_sale`). `on_sale` counts for
   the website too, which shows packs for sale only if its own `SHOP` is `on`.
8. **Try it with a license tester** (Play Console > Settings > License testing), who pays nothing. The shop shows
   up under Puzzles once a player has earned Pack 1 (10 mastered words). Buy a pack; buy the same kind again; close the app right after paying, then open it; pay with the slow
   test card; refund in Play Console, then buy another and see the first one go.
   Clear the trial purchases with `delete from public.pack_purchases where provider = 'play';`.
9. **The 12 testers**, 14 days in a row, then apply for production.

## Before the first sale

- A puzzle in a pack uses a wrong phrase for EMIT: see `BACKLOG.md`.
- A lawyer reads `app/terms.tsx` and `app/privacy.tsx`, with minors in mind.
- Google takes care of sales tax on Play sales in the US and most countries; check yours.
