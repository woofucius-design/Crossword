# Selling packs and launching on Google Play

What the rules were when last looked up (January 2, 2027), what is done, and what is left. Look the
rules up again before a release: Google moves them every year.

## Rules

| Rule | What it means here |
|---|---|
| New apps target Android 16 (level 36) | Done: Expo 58 |
| Works with 16 KB memory pages | Needs Expo 53 or newer. Done; check the finished file in Play Console |
| Play Billing version 8 or newer | To check when the billing library is added |
| New **personal** developer accounts: 12 testers opted in for 14 days in a row before going public | Owner. Business accounts are exempt |
| Packs sold inside the Android app go through Play Billing. In the US other ways are allowed, for a fee | Use Play Billing |
| A pack bought elsewhere may be used in the app after logging in | Packs belong to the account, so this works by itself |
| An app with accounts lets people delete theirs, in the app and from a web page | To do |

## Fees on a $1.99 pack

- Google Play (US): 10% service fee plus 5% billing fee, about $0.30.
- App Store: 15% in the Small Business Program, which has to be applied for, about $0.30.
- Stripe on the website: 2.9% plus $0.30, about $0.36. Sales tax is ours to handle.

The website becomes the cheaper one above about $2.50, so it suits a bundle, not a single pack.

## Done

- Expo 52 to 58, which the rules above need.
- The website's shop: see `SHOP_SETUP.md`. Off until it is set up.

## To build

1. Login in the Android app by email code: a session kept on the phone, the age question without
   `window`, and account deletion, with a web page for people who no longer have the app.
2. Buying through Play Billing. The server checks the purchase with Google, then calls the same
   `grant_pack` as the website; refunds call `revoke_pack`.
3. Terms, refund and contact pages, and the privacy page brought up to date.
4. `STORE_LISTING.md` again: it still says no account, no data collected and nothing for sale.
5. A run on real phones: see `MOBILE.md`.

## Only the owner can do

- Open the Google Play developer account, and find the 12 testers.
- Decide the age range the listing is for.
- Create the packs as products in Play Console, and give the server access to check purchases. Keys go
  straight into Supabase, never into a chat or this repository.
