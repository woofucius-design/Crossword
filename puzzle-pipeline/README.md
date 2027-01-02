# Puzzle pipeline

Produces `src/data/corpus.json`, the puzzles bundled into the app.

```bash
pip install -r requirements.txt        # plus g++ for the solver
python3 make_puzzles.py --size 11 --count 45 --seed 1 --weak 1 --phrases 2 \
        --phrase-cap 2 --avoid output/pool/*.jsonl --out output/pool/new.jsonl
python3 make_puzzles.py --size 15 --count 15 --seed 2 --weak 5 --phrases 1 \
        --phrase-cap 2 --grids 12 --node-limit 1500 --restarts 8 \
        --avoid output/pool/*.jsonl --out output/pool/new15.jsonl
python3 publish_puzzles.py --add output/pool/*.jsonl    # into the reserve
python3 publish_puzzles.py --top-up                     # schedule a month ahead
```

Use a new `--seed` for each run. Work in rounds of about 45, with `--avoid` on
everything made so far, or the same words and phrases win every time. One core
makes about fifty 11x11s a minute, or three or four 15x15s. Publishing
then orders the days so that phrases and theme words stay far apart.

## Making a pack

The puzzles that are sold are never in this repository, which is public. They live in
`private/`, which git ignores; `private.py` says how to get it back and where the copy is.

```bash
python3 make_puzzles.py --size 11 --count 45 --seed 1 --out private/new.jsonl    # many more than needed
python3 make_puzzles.py --size 11 --count 45 --seed 2 --arcane --bad --phrases 1 --out private/x.jsonl   # for Expert
python3 choose_set.py medium private/*.jsonl --out private/set.jsonl             # the best set of twelve
python3 tune_clues.py medium private/set.jsonl --out private/tuned.jsonl         # clues that fit the level
python3 refill.py medium private/tuned.jsonl 3 --remove "WORD" --out private/fixed.jsonl   # part of one again
python3 check_all.py                  # everything wrong with every puzzle, free and sold
python3 check_all.py --used           # count the answers again once new puzzles are in
python3 pack_pools.py OUTSIDE_THE_REPO     # the files for the app and for Supabase
```

1. **Grids.** `make_puzzles.py` fills layouts from the word list, `plan_puzzles.py` round words
   chosen beforehand. Each keeps the promises of only one level: `out_of_place`.
   Only words whose clues were measured are used, unless `--untested` says otherwise. Few layouts
   can be filled, least of all at 15x15, so `--like private/spare.jsonl` uses those of grids that
   were: thirty of them a minute, each with a phrase, where new layouts give one.
2. **The set.** `choose_set.py` draws 500 sets at random and keeps the one with the lowest score.
   A word of vocabulary is worth less the more puzzles teach it already (`met.py`): 1.3 for a new
   one, half a word by the fourth puzzle, and in five it costs something, as in the fill itself.
   What counts is listed at the top of the file.
3. **Clues.** `tune_clues.py` changes only clues, until the puzzle takes as long as its level
   should and every crossing is fair. New clues are measured first, with `cold.py`.
4. **Repairs.** `refill.py` opens part of a grid again. A tight grid may have no other way to be
   filled from measured words: then take another grid.

## How an answer is picked

`fill.cpp` always fills the slot with the fewest words left that fit. It scores each of those and
tries the best 24, going back when stuck:

- by tier, with the usual `--sat-bonus` of 3: words chosen beforehand +6, vocabulary and
  phrases +3, other forms of vocabulary (a word has up to three, but seldom two phrases) and words it
  can clue +1.5, good fill 0, worn -3, the worst of those -6, weak -6, bad -12
- how many words could still cross it, letter by letter: the most important part in a tight spot
- less for a word that is in many puzzles already
- a little chance, so no two runs are alike

The longest slots take only vocabulary. Caps are absolute: once a grid has its weak or its worn
ones, no other can go in.

| Tier | Where it is listed | Easy to Hard | Expert |
|---|---|---|---|
| Good | rated G | free | free |
| Worn | in over 4% of puzzles, `data/used.tsv` | capped; over 7% counts twice | the same |
| Weak | rated W | capped | capped |
| Bad | `data/fills.txt` | never | one, if it is good for two more vocabulary words |
| Banned | rated X, `data/fills.txt` | never | never |
| Names | `data/fills.txt`, those not taught in school | never | never |

`fills.py` has the caps and costs. `make_puzzles.py --bad` fills each layout with and without a bad
one, and keeps it only when it pays. People and places are answers only if students meet them in class: `data/names.txt` has all that may be
used, and a new one is added there first. **Other endings.** ERODES teaches ERODE, and collects it. `data/inflections.tsv` has 3,200 endings a grid
of 11x11 or more may use, for half what the word itself is worth to the filler: at the full price they
only push out the words themselves, and in a 9x9 they gain nothing. They bring a 15x15 two more words of
vocabulary. Most have no clue, so `choose_set.py` lists the ones to write, and nothing is published
without. `data/pairs_inflected.tsv` does the same for vocabulary as the clue: "Chortled" for LAUGHED.
`inflect.py` makes both lists; a person reads them.

**Locked puzzles.** People are playing the starters, and each daily from its day on, so publishing refuses
to change the grid, clues, hints or difficulty of one: `data/locked.json`. A daily locks by itself. For a
change of clues there is `publish_puzzles.py --unlock "starter 3"`, which then locks it as it has become.
Of a daily, only clues may change, as the same grid keeps everyone's progress. A starter that isn't good
enough is replaced whole, with none of its old words: a few changed clues would feel like solving it again.

**Synonyms.** A card says what a word is like: "Like: mourn", from `data/pairs.tsv`, or `data/like.tsv` where
that has none. Everyday words only, and not one the meaning already has: two hard words that are new together
get mixed up. `data/apart.tsv` has pairs of close vocabulary and what sets the two apart. The card links them
once a player knows both, and the quiz never offers one against the other.

**Scenes and stories.** Every puzzle is built round words of one scene, a trial or a voyage:
`data/scenes.txt`. They go together because one story could use them, not because they mean alike, since
near synonyms learned together get mixed up. `make_puzzles.py` shares its puzzles out among all the
scenes, or takes one with `--scene TRIAL`; `plan_puzzles.py` with a scene's words fits more of them in
(`--plan 4`, and `--phrases 1` for Hard); and `choose_set.py` leans towards grids with many words of one.

Every puzzle has a story, told after the solve: `data/stories.txt`, and `private/stories.txt` for packs, as a
story gives answers away. It uses the words that belong together, in the sense we teach, and leaves the
rest out: with fewer it is shorter, down to one sentence with two words. Publishing refuses a puzzle
without one, a word that isn't in its puzzle, and a story too long for the words it has.

**Vocabulary as the clue.** "Nimble" for AGILE teaches NIMBLE as well as putting it in the grid would, and
is the only way in for words too long or awkward to be answers. `data/pairs.tsv` has the pairs that may
be used: proposed for every word, checked by someone else, then solved cold. An 11x11 usually has five
or six answers that could be clued so. `with_pairs` in `tune_clues.py` picks up to `MOST_PAIRS` of them,
words no puzzle has yet first, once the grid is made; `fill.cpp` and `choose_set.py` lean a little
towards such answers. Each word it brings needs its sentences in `data/use` and `data/context`.

A vocabulary word is never clued by a blank
(`proves_nothing`), though its hint may be one. `data/retired_clues.txt` has clues that were given up, word
for word, and publishing refuses them.

A good puzzle with a few more worn words than that goes to `data/reserve.jsonl`, for a daily. The
calendar keeps those words two weeks apart where it can (`TIRED_GAP`).

Puzzles made before these rules are in `data/older_grids.txt`,
and stay until they are done again. Puzzles built on the device never have a bad one.

## The pieces

**`data/curated/*.tsv`, the word list.** About 17,700 answers, phrases
included, each with a clue written for it and a rating: G (good), W (weak: names,
abbreviations, crosswordese) or X (never use). `data/fills.txt` sorts the weak ones further. SAT words also carry a plain-English
definition and a second clue, which the app offers as a hint. Only these words
can appear in a puzzle.

This replaced clues extracted from dictionaries. Those were tuned for weeks
and still produced MORE -> "Hill" and FLOWS -> "Undergoes menstruation", and
the open word lists behind them contained slurs that reached finished grids.
A blocklist only stops what someone thought of; an approved list stops the
rest.

To change a clue, edit its line and run `publish_puzzles.py`. To add words,
put them in a file and run `curate.py export`, write the batches to
`data/curated/BRIEF.md`, then `curate.py check`.

**`nyt_grid.py`, the layouts.** Every puzzle gets its own grid: 180-degree
symmetry, black squares up to about a sixth of the area, no clump over three.

**`fill.cpp`, the solver.** Called by `make_puzzles.py`. The editorial rules
are constraints inside the search: SAT words in the long symmetric theme
slots, a cap on weak entries, never two answers from one root.

**About a month at a time.** Only the next month or so is scheduled; the rest
wait in `data/reserve.jsonl`, where they can still change. Once a month, run
`publish_puzzles.py --top-up`, commit and deploy. The web build says how many
days are left, with a warning under 14. If the calendar ever runs out, the app
stays on the last puzzle.

**Tricky clues.** An everyday word is hard because its clue is clever, never
because the meaning is obscure: SAW is "Dated", not "Old proverb". Only SAT words
may be clued by a meaning the solver doesn't know yet, since learning it is the
point. In starters and Packs 1 to 5, a corner that is nearly closed off always
keeps one everyday answer with its plain clue (`open_up` in `evenness.py`).

Publishing also refuses a clue that contains another answer of the same puzzle
(ISLE as "___ of Man" beside MAN), and one answer made from another (EERIE,
EERIER).

**How hard a puzzle is.** Two measures, used together (`cold.pace`). `evenness.py`
models it from the words and the kind of clue. `cold.py` measures it: solvers answer
every clue with no letters in, and say how many people would. The model alone called
a puzzle Hard whose playful clues gave the answers away. Neither beats the other over
a tester's 24 solves, so a label only moves when both together say so. New clues:

    python3 cold.py --ask DIR --batches 8    # questions for the solvers
    python3 cold.py --read DIR               # their answers, into data/cold.tsv
    python3 cold.py --report

A puzzle can have clues of its own, under `o` in its file, on top of those picked from
the lists. They are how a puzzle that plays too easy is fixed without touching others.

**`make_theme.py`, synonym Sundays.** Four long answers share one clue.
`data/themes.json` has each group, its clue, and a note on what sets each word
apart, shown after the solve. `publish_puzzles.py --theme DATE FILE` puts one on
a Sunday that hasn't been played. `data/synonyms.txt` keeps near-synonyms out of
the same quiz question.

`make_long.py` builds a big puzzle around a mirrored pair of 13, 14 or 15-letter
answers from `data/long.txt`, which random grids almost never have room for:

    python3 make_long.py --minutes 2 --seed 1 --out long.jsonl
    python3 publish_puzzles.py --put 2027-02-07 long.jsonl   # one Sunday
    python3 publish_puzzles.py --add long.jsonl              # the rest, in reserve

**`publish_puzzles.py`, the calendar.** `data/calendar.json` holds one grid per
day. It is **append-only**: once the app has shipped, a date must keep its
puzzle or saved games and shared results will point at a different one.
Publishing refuses to write anything if a puzzle breaks a rule.

**`make_sets.py`, the starters and bonus packs.** Twelve undated starters in
`data/starters.json`, and nine sets of six in `data/bonus.json` that open as a
player masters words (thresholds in `src/data/packs.ts`). They are played back
to back, so within a set no answer, root or clue comes up twice, and pack 1
avoids the starters too. Publishing checks this. The script keeps puzzles that
don't clash and remakes the rest. Fixed once shipped; add new packs at the end.
A puzzle that comes with its clues (`k`) keeps them, as in packs 7 to 9, which were tuned first.
`data/bonus_spare.json` holds four Hard ones taken out of packs 4 to 6, for later packs. Their
goals need no change: one opens every 50 words.

**`data/phrases.txt`, answers that are phrases.** Each is clued by the SAT word it
means: "Retaliate" for GET EVEN. Only things people really say, and only where
one could replace the other in a sentence. Solving one collects the SAT word.
`make_puzzles.py --phrases` says how many a puzzle must have. Every pair was
checked by someone else for meaning: a loose one teaches something wrong. Those of six letters or fewer also go in any slot of a Hard or Expert puzzle,
where they count as vocabulary: starred, and picked before everyday words.

**`data/vague.txt`, clues that only name a kind of thing.** "Joints" for KNEES. Fair, but Easy
and Medium don't use them.

**Adding or dropping vocabulary.** `VOCAB.md` has every step, and `vocab_check.py` says what a word still lacks.

`data/extra_sat.tsv` holds SAT words the source list lacks (PRAGMATIC, AMBIVALENT, ELUSIVE).
The source list has gaps, mostly in adjectives (it had COMPLICITY but not COMPLICIT), and
no list has the words people meet in novels (CLAMBER), so add ones you miss there.

**`data/arcane.tsv`, words from beyond the SAT.** Hard because few people meet them
(EIDETIC), never because they are archaic, regional or jargon. Publishing allows one in a
Hard puzzle, two in an Expert one and none below that. Their crossings should be fair:
most players will need every letter.

**Crossings that rescue.** Publishing lists hard words with four letters in a row that no
easy crossing gives ("crossings don't rescue"). Not knowing two words should slow a
player down, not stop them: give a crossing there a plainer clue. Abbreviations and
trivia never count as easy (SDI). Puzzles already out are left alone.

**`data/levels.txt`, how hard each answer is.** Judged by hand, from 3 (met in
books) to 5 (obscure). How common a word is in print turned out to be a poor
guide: it rates SLEET as hard. The app also uses the levels to pick a player's
best word (`src/game/bestWord.ts`). Judge new words when you add them.

**Short answers.** Nine in ten of the answers we use too often have three letters, and there are three
times as many good words of four. So at 11x11 `make_puzzles.py` looks at 30 layouts for each puzzle and
counts three-letter answers against them. Twice over, that took a fifth off the overused answers and
taught about a word more. A hard limit of five or less hardly ever fills, and at 9x9 it made no
difference. But short answers are how a beginner gets in: a casual player finished 83% of such grids,
not 89%. Use `--footholds` for Easy.

**`casual.py`, for people new to this.** The other measures time a strong solver, who is
slowed by a word they don't know but never stopped. This one plays each puzzle a few hundred
times as someone who does few crosswords, and says how often they finish without help and
where they get stuck. A tester spent 35 of 52 minutes on two corners of an Easy daily; it gave
that puzzle 59%, and named the three answers they could not get. How many taught words cross
each other hardly matters: what does is whether plain answers lead into them. An Easy daily
should let nine in ten finish (`ENOUGH`), and `ease()` finds the few clues to change.

**Getting started.** What frustrates a beginner is a blank grid. By 1,700 first looks in real solves, a
clue the blind solver gets nine times in ten goes in straight away 57 times in 100; one at 80 to 89%,
which sounds easy, only 32. An Easy puzzle tuned to the middle of its range had 30% of the first kind, and
took a strong player three minutes to get nine answers into. So Easy isn't tuned to a pace: `open_up()`
gives every answer the plainest clue we have, and `check_all.py` names an Easy with fewer than `WAYS_IN`
of them. Medium is tuned, and
then its hardest clues are made plain until three in ten are got at a glance: the Mediums that felt right
had that, and one with 18% felt hard. `data/not_plain.txt` lists clues that score well and still make a person stop and think.

**`replay.py`, what a solve report says.** It plays one back, answer by answer. A pause of over a minute
isn't counted: the player was probably away, and it says nothing of the puzzle.

**`evenness.py`, hard all over.** A few rare words in one corner of an easy grid
make a bad Hard puzzle. So this plays each puzzle, always taking the easiest
answer next given the letters already in, and sees which area is hardest. Then
it gives trickier clues to answers everywhere else until the rest is about as
hard, or as hard as the day's `TARGET` if that is higher. The words never change. The
finished puzzle's middling area decides its
label. Nothing is capped. Publishing lists any day that stayed uneven, which
means it wants more clues.
Every area keeps at least one answer that is easy to get (`WAY_IN`), since a corner
with no way in is a dead end, not a challenge. The starters and
bonus packs are done the same way. Starters show the whole range on day one
(`STARTER_TARGET`). Packs climb slowly from Easy, then settle: one Medium to warm
up, three Hard and an Expert finale. Dailies are four Easy, two Medium and one Hard a
week (`TARGET`).

**`data/lively/*.tsv` and `data/expert/*.tsv`, livelier and trickier clues.**
`ANSWER<TAB>CLUE`. Lively ones are for everyday words. Expert ones serve Expert
mode, and from Wednesday on the evening-out too; for SAT words they keep the
tested meaning. The plain clue stays as a free hint. A playful clue should
surprise and then be obvious; if it is only another definition, leave the word
out. Test each batch blind.

**What makes a clue hard.** Not cleverness: a riddle with one answer is solved on
sight. A hard clue is short and has several honest answers, so only the crossings
can settle it: ADAGES, "Saws"; DISOBEDIENT, "Not minding". To test a puzzle, have
someone answer its clues with no letters and say which they are certain of. Expert
1, which plays properly hard, scores 26% right and certain. A Saturday that felt
easy scored 59%.

**`data/experts.json`, the Expert shelf.** Six puzzles with phrases and Expert clues,
three 11x11 then three 15x15, open to everyone as a taste of the hardest there is. Grids of 72 words, the usual limit for a hard newspaper
puzzle, can't be filled from the current list (650 tries, none): they need far
more phrases.

**`data/expert/*.tsv`, the Expert clues.** `ANSWER<TAB>CLUE`. A puzzle offers
Expert mode once every answer in it has one; publishing works that out. What
makes a good one: a familiar word seen from an odd side (NAME, "Handle"), not
an obscure fact; exact part of speech, number and tense; "?" when it is a pun;
the tested meaning for SAT words. Before publishing a batch, have someone who
hasn't seen the answers solve it from the clues and a crossing letter or two.
That caught five of the first eighty, one of them a factual slip.

Who it is for: students of about 15 to 17 getting ready for the SAT. A word counts if using
it in conversation would make someone sound smart, and not strange. It can't only name one thing,
unless it is also said of people or ideas (CHAMELEON, but not CRUSTACEAN). A clue teaches a word or asks
for something met in school. No pop culture, brands or local trivia: `data/pop.txt` has the names
that stop a clue from being published. People and places from school may be answers
(`data/names.txt`), but no two of them may cross.

Players can have a puzzle built on their own device, round words they are still learning
(`src/game/build.ts`). `build_bank.py` writes what that draws on, `src/data/bank.json`: words
whose clues blind solvers have tried, and the 9x9 patterns in `data/layouts_9.txt`, which are all
the open ones whose words have three to seven letters and that fill quickly. Publishing runs it.
`layouts_long.py` makes the patterns for longer words: square ones with places for eight letters,
and wide ones, five rows deep with a word of nine to seventeen right across. After adding words,
`scripts/unbuildable.ts` tries each long one. If any won't go, the
bank needs more everyday words with its awkward letter.

`data/not_sat.txt` lists everyday words from the source SAT list that don't
count as SAT words.

## Older scripts

`generator.py`, `marquee_15.py`, `puzzle_factory.py`, `seed_15.py` and the
`build_*`, `clue_*`, `enrich_*` and `survey_*` scripts belong to the previous
approach and feed nothing the app uses. `data/sat_words.json` is still the
list of what counts as an SAT word.
