# Store listing draft

For the Android app with login and packs on sale (`PLAY_LAUNCH.md`). The iPhone
app has login but sells nothing. Recheck it if you add ads, analytics or the AI
backend.

## Before you submit

- **The name.** No app called Dexword turned up when it was chosen. Search both
  stores and uspto.gov once more before submitting. Write it "Dexword", never
  "DeXword": DeX is Samsung's.
- **The SAT trademark.** Use it to describe what the app is for, never as if
  the College Board were involved. Keep the notice at the end of the
  description; the same line is in the app under Profile.
- **Privacy policy URL.** `https://dexword.com/privacy`. It has to name a contact:
  set `CONTACT` in GitHub, then deploy the website.
- **Account deletion URL** (Google Play). `https://dexword.com/delete-account`

## Text

**Name** (30 characters max)
Dexword: Vocab Crosswords

**Subtitle, App Store** (30 max)
A daily puzzle that sticks

**Short description, Google Play** (80 max)
A daily crossword built from SAT words. Free to play, no ads, works offline.

**Keywords, App Store** (100 max)
vocabulary,words,test prep,study,flashcards,quiz,spelling,english,reading,word game,daily puzzle

**Description**

> Learn SAT vocabulary by solving a crossword a day.
>
> Every puzzle is built around SAT words. You work them out from the clue and
> the letters that cross them, which is a far better way to remember a word
> than reading it off a list.
>
> A NEW PUZZLE EVERY DAY
> The same puzzle for everyone: quick 11x11 grids through the week and a big
> 15x15 on Sundays. Every day you show up, that day's puzzle is yours to keep
> and replay.
>
> NEW TO CROSSWORDS?
> Twelve starter puzzles are ready from the first minute, from 3-minute minis
> up to a full-size grid.
>
> MORE AS YOU LEARN
> Master words to open bonus packs. Want even more? Extra packs of six puzzles
> lean towards words that are new to you. Pay once and keep them, no subscription.
>
> THE WORDS YOU SOLVE ARE YOURS
> Each SAT word you solve joins your collection with a clear, modern
> definition. Dexword keeps track of which ones you're about to forget and
> brings them back as flashcards and quizzes.
>
> SEE YOUR WEEK
> Every Monday, a recap of the words you collected, ready to share with friends
> or show a parent.
>
> A STREAK THAT FORGIVES
> Miss a day and a streak saver covers it, automatically. No guilt.
>
> HINTS THAT TEACH
> Stuck on an SAT word? Ask for another clue before you reveal a letter.
>
> NO STRINGS
> No ads, and the daily puzzle is free. Works offline. You don't need an account;
> with one, your words are safe if you lose your phone.
>
> SAT® is a trademark of the College Board, which is not affiliated with and
> does not endorse this app.

## Forms

| Question | Answer today |
|---|---|
| Contains ads | No |
| In-app purchases | Android yes, iPhone no |
| Account required | No. To review login, Google needs a working one: login is by emailed code, so explain that and say everything but extra packs works without it |
| Can people delete their account | Yes, in the app and at the address above |
| Is data encrypted on the way | Yes |
| Category | Education; second choice Word games |
| Target age | Your decision. Including under-13s brings COPPA and the stores' family policies. |

### What data, for Google's Data safety and Apple's privacy label

None of it is used for advertising or passed on. Suppliers who work for us (Supabase, Resend) don't
count as sharing.

| Data | When | What for | Optional |
|---|---|---|---|
| Email address | logging in | account | yes |
| Name (or nickname) | logging in, if they set one | account | yes |
| User ID | logging in | account | yes |
| App activity: progress, words, times | logging in | account, app works | yes |
| App activity: how they solve | only after agreeing | analytics | yes |
| Purchase history | buying a pack | app works | yes |
| Other user content, crash logs | sending feedback | support | yes |

## Screenshots

Drafts at 1290 x 2796 come from the web build:

```bash
npm run build:web && node scripts/store_screenshots.js   # writes docs/store/
```

They show sample progress and a 14-second solve, so retake them on a real
device before submitting.
