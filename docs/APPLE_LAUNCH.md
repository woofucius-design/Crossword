# Launching on the App Store

What the rules were when last looked up (January 2, 2027), what is done, and what is left. Android goes
first: [PLAY_LAUNCH.md](PLAY_LAUNCH.md) has what the two share, such as the database and the settings at
expo.dev.

## Rules

| Rule | What it means here |
|---|---|
| Built with Xcode 26 or later. From **April 2027** the iOS 27 SDK | Expo 58 builds for iOS 16.4 and up. Expo picks the Xcode version: check it in the first build's log |
| Packs are bought with Apple's In-App Purchase | Done. A pack bought on Android or the web may only be used in the iPhone app if the app sells them too |
| Logging in with Google needs Sign in with Apple beside it | Not needed: the app only logs in by email code |
| People can delete their account in the app | Done: Profile > Account |
| Only Apple can give money back | Done: refunds take the pack back. We can't send money ourselves |
| No 12 testers. TestFlight takes up to 100 of our own and 10,000 others; the first build for the others is reviewed | Owner |
| Selling in the EU shows the seller's address, phone and email in the store | Owner: or leave the EU out |
| Texas, and from 2027 Utah, Louisiana and Alabama: apps use the age group the store gives them | **Open**, for Google Play too. Sources disagree on the dates: see below |

Fee: 15% in the Small Business Program, about $0.30 of $1.99. It has to be applied for, and starts after the
month it is approved. Without it, 30%.

## How buying works

As on Android, with these differences (`supabase/functions/_shared/apple.ts`):

- The app sends the number of the sale to `apple-purchase`, which asks Apple about it. The app closes the
  sale with Apple only after the pack was handed over, so an interrupted one comes back at the next start.
- Apple writes to `apple-notice` when money went back. We believe only what Apple then answers.
- If no puzzles are left for a pack that was paid for, the sale stays open. The player gets the pack once
  there are new puzzles, or asks Apple for a refund. Keep well stocked.
- A child's purchase can wait for a parent ("Ask to Buy"). The pack follows by itself.
- TestFlight and Apple's reviewers don't pay. Those sales are filed as `trial ...`.
- If Apple turns a refund around again, the pack doesn't come back by itself.

## What is left, in order

Keys go straight into Supabase or Expo, never into a chat or this repository.

1. **Owner: join the Apple Developer Program**, $99 a year, at developer.apple.com. Start early: most are
   done in days, but people report weeks. The name must match the ID exactly. As a person, that legal name
   is shown as the seller; a company needs a D-U-N-S number.
2. **Owner: App Store Connect > Business.** Accept the Paid Apps agreement, fill in bank and tax, then
   apply for the Small Business Program. Nothing can be sold, or even tried, before the agreement is active.
3. **Owner: create the app**: bundle id `com.dexword.app`, name "Dexword: Vocab Crosswords". Creating it is
   also what reserves the name.
4. **First build**: at expo.dev as for Android, but platform iOS and profile `production`. Expo needs access
   to the Apple account once to make certificates. Then *Submit* sends it to TestFlight.
5. **Owner: products.** In-App Purchases, type **Consumable**, product id the same as the pack's key:
   `easypack`, `mediumpack`, and so on. $1.99. A product id can never be used again once deleted. Consumable
   because the same kind can be bought again, with other puzzles; the account is what keeps them.
6. **Owner: let our server ask Apple.** Users and Access > Integrations > In-App Purchase: make a key. Then

   ```
   supabase secrets set APPLE_ISSUER_ID=... APPLE_KEY_ID=... APPLE_PRIVATE_KEY="$(cat SubscriptionKey_....p8)"
   supabase functions deploy apple-purchase
   supabase functions deploy apple-notice
   ```

   In the app's page, App Information > App Store Server Notifications, put
   `https://<project>.supabase.co/functions/v1/apple-notice` in both boxes, version 2.
7. **Try it in TestFlight**: buy; buy the same kind again; close the app right after paying; Ask to Buy and
   a refund with a sandbox account. The shop shows up once a player has earned Pack 1. Clear trials with
   `delete from public.pack_purchases where provider = 'apple' and ref like 'trial %';`.
8. **Look at it on an iPad.** The app is for iPads too, so Apple tries it there and wants screenshots.
9. **Send it in**, with the forms from `STORE_LISTING.md`. The first products go in together with the app.

## Notes for the reviewer

> Everything but extra packs works without an account. To log in, enter any email address you can read: a
> new account is made and a code is emailed. Extra packs are under Puzzles after Pack 1 is open. They need an
> account because each one holds puzzles that player hasn't had, and is there on their other devices.

Apple sometimes refuses an app that asks for a login before buying. The note says why this one does. If it
is refused all the same, the way out is an account without an email, made silently when someone buys.

## The age laws

Texas's law covers new accounts already, by Apple's account; other sources put developers' duties at May 6,
2027, along with Utah's, Louisiana's at July 1, and Alabama's at January 1. Both stores have a way to ask
for a player's age group. We ask for a birth month ourselves and keep under-13s without accounts or
purchases, which may not be enough there. Ask a lawyer before the first release, then decide whether to
build it or to leave those states for later.
