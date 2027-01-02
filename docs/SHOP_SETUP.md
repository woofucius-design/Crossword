# Selling puzzle packs on the website

The shop is built and stays invisible until these steps are done. Do
[LOGIN_SETUP.md](LOGIN_SETUP.md) first: a pack belongs to an account, so that a
player can get it back on another device.

**Packs go on sale in the Android app first: that is [PLAY_LAUNCH.md](PLAY_LAUNCH.md).** It uses
steps 1, 2 and 4 here, and Google Play in place of Stripe. iPhones follow: [APPLE_LAUNCH.md](APPLE_LAUNCH.md).

A pack bought in the app is there on the website too, for anyone who logs in, as long as `SHOP` is
`gift` or `on` (step 5). With `gift` the website sells nothing.

## How it works

1. The player picks a pack. `buy-pack` looks up our price and opens Stripe's
   payment page. We never see a card.
2. Stripe tells `stripe-webhook` that the money is in. Only that message, signed
   by Stripe, hands out a pack. Coming back from the payment page does nothing.
3. The database deals six puzzles this player hasn't had in a pack, leaning to words
   that are new to them, and the app downloads them. From then on they work offline.
4. A full refund or a lost dispute takes the pack back. If a pack can't be
   filled after all, the money goes back by itself.

The puzzles are only in the database. Asking it for one you don't own gets nothing.

## 1. Database

In Supabase, **SQL Editor:** paste all of `supabase/migrations/003_packs.sql`, Run.

A database from when packs were 12 puzzles for $2.99 also needs
`supabase/migrations/006_packs_of_six.sql`. Packs people already have stay as they are.

## 2. Puzzles

The pack files are private and never go in this repository, which is public.
With them in a folder somewhere else:

```
export SUPABASE_URL=https://<project>.supabase.co
export SUPABASE_SECRET_KEY=...       # Project Settings > API Keys > secret
python3 puzzle-pipeline/upload_packs.py ~/packs/*.json            # says what would go up
python3 puzzle-pipeline/upload_packs.py ~/packs/*.json --upload
```

The secret key can do anything to the database. Don't put it in GitHub, in the
app, or in a chat. Run the same command again to fix a clue or add puzzles.

## A free pack for beta testers

This needs steps 1, 2 and 5 but not Stripe, and sells nothing. Also run
`supabase/migrations/005_gift_packs.sql`, then in the SQL Editor:

```sql
update public.pack_pools set gift = true;
```

In GitHub set the variable `SHOP` to `gift` (step 5 says `on`, for selling) and deploy.
Everyone who logs in can now choose one free pack, of any of those kinds. Who chose what:

```sql
select u.email, b.pool, b.bought_at from public.pack_purchases b
join auth.users u on u.id = b.user_id where b.provider = 'gift' order by b.bought_at;
```
 To end it, set
`gift = false`: nobody loses a pack they took.

## 3. Stripe

Use Stripe's test mode for all of this first.

1. Open an account at stripe.com.
2. Copy the **secret key** (Developers > API keys).
3. Deploy the functions with the [Supabase CLI](https://supabase.com/docs/guides/cli):

   ```
   supabase link --project-ref <project>
   supabase secrets set SITE_URL=https://your.site STRIPE_SECRET_KEY=sk_test_...
   supabase functions deploy buy-pack
   supabase functions deploy stripe-webhook
   ```

   `SITE_URL` includes the sub-path if there is one, such as `/Crossword`.
4. In Stripe, **Developers > Webhooks**, add an endpoint:
   - Address: `https://<project>.supabase.co/functions/v1/stripe-webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `charge.refunded`, `charge.dispute.closed`
5. Copy its **signing secret** and run
   `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`

## 4. Put packs on sale

New kinds of pack start at $1.99 and not for sale. In the SQL Editor:

```sql
update public.pack_pools set price_cents = 199, on_sale = true where key in ('easypack', 'mediumpack');
```

`on_sale = false` stops selling one. Players keep what they have.

## 5. Turn it on

In GitHub: **Settings > Secrets and variables > Actions > Variables**, add `SHOP`
with the value `on`, then run **Deploy website** again.

## 6. Try it

With Stripe in test mode, card `4242 4242 4242 4242`, any future date and any code:

- Buy a pack. It should appear within a few seconds of coming back.
- Open the site in another browser and log in. The pack should be there.
- Refund the payment in Stripe. After a reload the pack should be gone.

Then switch to Stripe's live keys: both secrets again, and a second webhook
endpoint in live mode. Test purchases are in the same table; clear them with
`delete from public.pack_purchases;` before the first real sale.

## Before taking real money

- **Minors.** Most players are under 18, and purchases by minors can be undone.
  The shop says to ask a parent. Have a lawyer check that this is enough.
- **Sales tax.** Digital goods are taxed in many places. Stripe can work it out
  or, for a larger fee, handle it for you. Neither is switched on here.
- **Refund policy, terms and a contact address** have to be on the site. Stripe
  asks for them too.
