# Dexword — SAT Vocabulary Crossword

A mobile-first vocabulary game for SAT prep. Play a daily crossword where the
featured answers are SAT words, collect those words like a Pokédex, review them
with AI-generated passages and quizzes, and write your own AI-graded passages.

Built with **Expo (React Native) + TypeScript + expo-router** from the design
handoff in [`design/HANDOFF.md`](design/HANDOFF.md).

## Getting started

```bash
npm install
npm start          # then press i / a, or scan with Expo Go
```

The app runs fully offline and v1 has **no backend by design**: the puzzles
ship inside the binary, progress lives on the device, and there is no signup,
no ads and no analytics.

Optional login on the website (Google or an emailed code) saves progress and
combines it across devices. It stays hidden until it is set up: see
[`docs/LOGIN_SETUP.md`](docs/LOGIN_SETUP.md). Two AI features (story passages
and passage grading) are likewise hidden until switched on in `.env`.

Puzzles are generated offline and committed as `src/data/corpus.json`; see
[`puzzle-pipeline/README.md`](puzzle-pipeline/README.md).

For building and shipping on iOS and Android — EAS profiles, icon generation,
and the Android-specific behaviour the code deliberately handles — see
[`docs/MOBILE.md`](docs/MOBILE.md).

```bash
npm run typecheck  # tsc --noEmit
npm test           # game rules, review schedule, and the puzzle corpus
npm run build:web  # static site in dist/
```

## Project layout

```
app/                       expo-router screens
  (auth)/onboarding.tsx     Optional setup, offered after a first solve
  (tabs)/                   Home · Puzzles · Collection · Review · Profile
  (tabs)/write.tsx          Passage Writing (hidden from tab bar)
  puzzle/[id].tsx           Full-screen crossword game
src/
  account/                  Optional login: merging and saving progress
  game/                     Crossword rules, state and clock (no UI)
  components/               UI primitives, crossword pieces, backgrounds
  theme/                    Design tokens, typography, animation curves
  data/                     Puzzle data, retention algorithm, AI client
  stores/                   AppStore — global state with AsyncStorage
  types/                    Shared TypeScript models
supabase/
  migrations/               Saved progress, readable only by its owner
  functions/                Edge Functions (Claude proxy for AI features)
design/                     Original design handoff + HTML references
```

## What's implemented

- **Each difficulty adds something,** explained at the start of
  its puzzles until closed, and always behind the level's name (`src/data/levels.ts`):
  Easy has common and uncommon words, every Medium a ✦ rare one, every Hard a phrase with
  its word count, and every Expert a ❖ word from beyond the SAT, with no word counts. The
  clues get harder at each step. Publishing refuses a puzzle that breaks this.
- **One yellow clue, one word.** When a clue is an SAT word itself (Brusque, for CURT) only
  the answer counts. The results offer the other one's meaning under it.
- **Phrases.** Some answers are whole phrases clued by the SAT word they mean, and
  solving one collects that word: Euphoric, OVER THE MOON.
- **Expert clues.** The free Expert shelf has trickier clues throughout. There is no
  switching: how hard a puzzle is comes with it, so its label and its times mean the same
  for everyone. A hint swaps one clue for its plain version.
- **Bonus packs.** Six sets of six that open as words are mastered: at 10,
  25 and 50, then every 50 (`src/data/packs.ts`), so the way to more puzzles is learning
  the words. That is about a pack a week for someone who learns a few words a day. They
  climb from three Easy and three Medium to two Medium, three Hard and an Expert by the
  fifth, and stay there, which leaves the dailies the easier side: four Easy,
  two Medium and one Hard a week, since everyone plays those and a streak hangs on them.
  The Puzzles screen keeps earned packs and extra ones apart: one is a reward, the other
  is for whoever wants more, and may one day be sold. An extra pack is twelve: two
  9x9, eight 11x11 and two 15x15.
- **The day ends on tomorrow.** Once the daily is solved, Home adds up the day
  and shows the next one, theme words hidden.
- **Feedback.** From Profile, the results, and the clue on screen (`Feedback`). Kept and sent
  later without a connection. If the app breaks there is a page that says so, with a way on
  and a way to report it (`CrashScreen`), and the website says when it can't load at all.
  Needs `supabase/migrations/004_feedback.sql`; read it with
  `select at, data from feedback order by at desc;`.
- **Proof that it works.** A hard word that once took work, was missed, or was studied
  here, and now comes straight from its clue, leads the results: when it was met, the
  practice since, and today. Once for each word, and never one they knew all along
  (`src/game/remembered.ts`).
- **A pack opening is a moment.** It drops in locked, the lock pops and its puzzles are
  dealt out (`PackUnlocked`): after the quiz or puzzle that earned it, never during one,
  and without the movement for anyone who asks their device for less.
- **Running out of packs is said plainly.** Past the last pack made, words mastered still
  count: a pack earned before it exists is the player's, and opens by itself once it is
  added (`packsOwed`).
- **Starter pack.** Twelve fixed puzzles, 7x7 to 15x15, open to everyone from
  the first launch.
- **Puzzle of the day.** The same for everyone: 11x11, or 15x15 on Sundays.
  Opening the app that day adds it to the player's bank to replay for good;
  missed days are not offered.
- **Crossword.** Saves as you go, clue
  stepping, check, reveal, a second clue for SAT words, on-screen and physical
  keyboards, two-column layout on large screens.
- **No giveaways.** Words are confirmed and collected when the grid is solved, or
  when the player checks. "Confirm words as I go" (off by default) restores
  instant confirmation; those solves don't count as no-hint.
- **Post-solve summary.** Time, streak, definitions of the puzzle's SAT words,
  and a result to share that asks a friend one or two of its clues, never the
  answers. The link opens on the first (`src/game/teasers.ts`).
- **Collection and review.** Solved SAT words are kept and scheduled by a
  forgetting curve, and a quiz brings back what is fading.
- **Each level has its own step.** Up to Learning, pick what the word means in a sentence,
  as the SAT asks. At Familiar, fill in the blank in another. At Strong, get it in a puzzle,
  mostly from its clue, which masters it (`src/data/quiz.ts`, `src/data/retention.ts`). The
  first sentence shows the word in use without explaining it, and its wrong meanings were
  chosen to make sense there: with any old ones, little else fitted, and solvers who couldn't see
  the word got 99 in 100. (With these it is still 96 for an expert, who can name the missing
  word. How students do is for testers to show.) The second is written so that only one word fits, and every wrong word was
  checked by a solver who couldn't see the answers (`puzzle-pipeline/context.py`). A word is asked
  once it has rested for 30 minutes and has something to gain, and mastered no
  sooner than the next morning and eight hours later (`sleptAt`). Cards hold only
  words the player has shown they don't know (`studyReason`): missed ones, then
  rare ones that were a struggle in a puzzle. A tester who struggled with 54 words knew
  23 of the 32 that weren't rare well, and 4 of the 22 that were (`maybeUnknown`). When
  we have a word wrong the results have a link to say so, "I know this one" or "I
  guessed this one", and a shared solve report includes it. New and fading words are the app's
  own doubts, so those go to the quiz. Cards are for studying and prove nothing:
  "Still learning" shows one once more at the end, and "I know it" takes it off the list
  until a quiz says otherwise. The few words no puzzle can hold are typed
  from their meaning instead (`typedOnly`), and stay out of the cards when that is due (`recallFirst`).
  A Strong or Mastered word shows its example sentence, unless that is about to be
  asked again (`sentenceKnown`). With nothing to study, a refresher goes over older words of every level, the
  shakiest first (`pickRefresh`). From a week after
  it was last tested a mastered word can be checked again, five a day at most: the ones
  likeliest to have gone (`checksFor`). Missed before or rare counts against a word;
  common, known on sight or still there at earlier checks counts for it. No word has a
  date of its own, so a busy week never comes back all at once.
- **Words hang together.** A word's card names an everyday word with the same origin and how
  they connect (`puzzle-pipeline/data/hooks.txt`: "Think of rodent: it gnaws; to erode is to
  eat away"), and its family. Family members in the collection are links; the rest are only
  named (`src/components/Relatives.tsx`).
- **Rarity, not difficulty.** Players see how hard a word is as Common, Uncommon or
  Rare (`src/data/rarity.ts`), from the ratings in `puzzle-pipeline/data/levels.txt`.
  Arcane is a fourth, for words from beyond the SAT (`puzzle-pipeline/data/arcane.tsv`): only
  in Hard and Expert puzzles, one or two at most, and behind the SAT words in cards and checks.
- **Streaks that forgive.** Consecutive days solved. Each run starts with one
  streak saver, spent automatically on a missed day; every 7 days earns another,
  two at most.
- **A friend can save a streak.** For three days, a friend's link to a missed
  daily wins that day back once it is solved from there. Home offers to ask only
  when it would restore a lost run (`src/data/rescue.ts`).
- **Words start where the player is.** A word's first level comes from how it
  was solved: how much was already filled in, looks at the clue, wrong tries
  (unless what they wrote fitted the clue as well: `puzzle-pipeline/data/fair.txt`, or
  was the answer one letter off). It counts as a struggle, and goes in the cards, only
  after a wrong answer or coming back to the clue and still not having it. A
  first look with nothing filled in is free, so trying the ★ clues first pays. One
  its crossings filled in, its clue never worked on, is *untested*, off the scale: the player was never
  asked, so it costs nothing, and knowing it later the same day counts in full.
- **Other forms of a word.** ABATED counts as ABATE: starred, collected and credited as
  it (`puzzle-pipeline/data/forms.txt`). RESILIENT and RESILIENCE are separate words that
  know about each other (`data/related.txt`): with one mastered the other starts at
  Strong, their cards name each other, and no puzzle or quiz question has both. Both
  lists are judged by hand, and `publish_puzzles.py` refuses a puzzle with a likely form
  that isn't in the first.
- **Packs from a pool** (`src/data/draw.ts`). Puzzles kept outside the app, numbered for good
  (Medium 9×9 #5), from which each player is dealt packs: the same number of each size, at
  random, never one they have had. Of a few hands it keeps the one with the most words new
  to them, but promises nothing about words. None is offered unless it can be filled. The
  public app has no pool; a private preview hands one in through `__EXTRA_PACK`. Once packs
  are sold, the dealing has to move to a server.
- **Mastering a word** always means coming up with it: at Strong, mostly from its clue in a
  puzzle after a night, or on sight in any puzzle.
- **Stuck on a recall question,** "I don't know" shows one more letter, then another for
  each tap. The first tap is a miss for the day, as the player has met the word before;
  the rest is for working it out.
- **On sight** means the player typed at least half the word on the first real look at
  its clue, with no wrong try first. The question is whether they know the word, not how
  fast it came: letters given help people find a word but don't teach it, and most words
  are ones they knew already. A first letter given counts as two. Below half, a lucky
  guess is possible (`evidence.ts`).
- **Quiz answers count by speed.** A quick right answer can skip a level and a
  slow one stays put, judged against the length of the question and the
  player's own pace (`src/data/pace.ts`). No timer is ever shown.
- **In progress.** Home lists up to three puzzles left part way, the last one played
  first, for two weeks. After that only the Puzzles tab says Resume.
- **Nothing earned is lost.** A copy of the save is made each day (`src/stores/keep.ts`).
  A save that can't be read, or comes back empty, is replaced from it, and an empty
  start never writes over what is stored without looking again.
- **Progress.** A tab for how it is going: this week, the streak on a calendar, words by
  level, earlier weeks and recent solves. Profile is only the player and their settings,
  opened from the avatar in the corner of every tab.
- **Weekly recap.** Monday to Sunday: words collected, days played, reviews.
  Words are grouped by rarity, hardest first. Two shares: numbers for friends, the
  hardest words and their definitions for a parent.
  Home shows last week's until it is opened and for the rest of that day; the Progress
  tab has every week.
- **Daily reminder.** Offered once, after solving a daily. Local notifications
  only: they skip days already solved and stop two weeks after the last visit.

## Look

- The logo is a crossword: DEX down and XWORD across, sharing a gold X (`Logo`). It types
  itself in on the first opening of the day, and `scripts/gen_assets.py` draws the icons
  from the same idea. The name is written Dexword. Storage keys still say `lexicon`: that
  was its first name, and changing them would lose everyone's progress.
- One gold button to a screen: the main thing to do there. Everything beside it is
  secondary (`Button`). A card with a button opens from anywhere on it (`CardPress`).
- Colors mean something: gold is the main action and what is selected, purple packs
  earned and mastery, mint done, blue rest and savers, orange the streak. Lines and
  fills for each are in `src/theme/tokens.ts`; don't mix new ones in a screen.
- Text comes in 11, 13, 14, 15, 17, 20, 22, 28, 34, 44 and 56. Definitions are upright
  serif, example sentences italic.
- Icons are Ionicons; emoji only for avatars and shared text.
- `ScreenTitle`, `StatTiles`, `EmptyState` and `Offer` are the same on every screen.

## Putting the website online

The website is the whole game, and it is where shared results lead: a friend
taps the link and plays the same puzzle, with the sender's time to beat.

**GitHub Pages:** once, set repository Settings > Pages > Source to "GitHub
Actions". Then Actions > Deploy website > Run workflow.

**Any other host:** upload `dist/` after building it for your address:

```bash
WEB_ORIGIN=https://your.site npm run build:web
```

Then set `EXPO_PUBLIC_SHARE_URL` to the same address when building the phone
apps, so results shared from them carry a link too. A shared link opens its
daily for a week; after that it leads to the current one.

## Configuration

| Variable | Effect when set |
|---|---|
| `EXPO_PUBLIC_SHARE_URL` | The website's address, for links shared from the phone apps. The website itself doesn't need it. |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Where solve reports go, for players who agree to share them ([docs/SOLVE_REPORTS.md](docs/SOLVE_REPORTS.md)). |
| `EXPO_PUBLIC_LOGIN` | `email` or `on` also shows login on the website, `on` with Google ([docs/LOGIN_SETUP.md](docs/LOGIN_SETUP.md)). |
| `EXPO_PUBLIC_SHOP` | `on`, with login, also sells puzzle packs ([docs/SHOP_SETUP.md](docs/SHOP_SETUP.md)). |
| `EXPO_PUBLIC_AI` | `on` also shows the AI story and writing features. `ANTHROPIC_API_KEY` stays in the edge functions, never in the app. |
