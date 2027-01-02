# Adding and dropping vocabulary

Every step that past word changes needed, in order. `vocab_check.py` says what is still to do:

    python3 vocab_check.py REDACT ZANY    # all there is about these words, what they lack, where they are used
    python3 vocab_check.py                # every word the app teaches, and what dropped words left behind

It reads the sold packs too, so put them in place first (`private.py --from`, with `pack-source.json` of the private
preview). The repository is public: nothing a sold puzzle has may end up in it, in a commit message or in this file.

## Does it count?

A word counts if it passes **either** test:
- using it in conversation would make someone sound smart, or
- plenty of players of 13 and up couldn't say what it means.

And none of these is true:
- it would sound strange, or nobody ever needs it
- it is only the name of one thing (MILLET, ALTAR, MOAT), unless it is also said of people or ideas
- it is only another form of a word everyone knows, with the same meaning
- it isn't fit for a ten-year-old.

When unsure, more words rather than fewer, but the owner decides. Look in `data/not_sat.txt` first: a word there was
turned down or dropped, with the reason above it. Don't bring one back unasked.

Then look around it. Words of the same kind go in together (AUTOCRACY brought OLIGARCHY), and so does a relative that
is worth knowing by itself (`data/related.txt`).

## Adding

Needed before any puzzle teaches it:

| # | What | Where | Rules |
|---|---|---|---|
| 1 | Meaning and second clue | `data/extra_sat.tsv`: `WORD⇥meaning⇥second clue` | Meaning under 100 letters, plain, never the same thing twice. This line is what makes it count, unless it was in `sat_words.json` all along |
| 2 | Its clue | `data/curated/zz_next.tsv`: `WORD⇥G⇥clue` | Under 60 letters. Never a blank, another vocabulary word, a word of the same root, or pop culture. Point at what sets this word apart. Check that it has no line in `curated` yet: the last one wins |
| 3 | Rarity | `data/levels.txt`, under `[3]` Uncommon, `[4]` Rare or `[5]` Rare and obscure | Of 100 good 16-year-olds, how many know it: over 67 Common (no line), 33 to 67 Uncommon, under 33 Rare. Beyond the SAT: `data/arcane.tsv` instead of steps 1 to 3 |
| 4 | Sentence with a blank | `data/context/13.txt`: `WORD\|n, v, a or r\|sentence with _` | Only this word fits. Then `python3 context.py` picks wrong words into `choices.tsv`. Take out any that fit too; three must be left |
| 5 | Sentence that uses it | `data/use/01.txt`: `WORD\|sentence with _\|WRONG,WRONG,...` | Shows the word without explaining it. Wrong ones are vocabulary whose meanings would make sense there. Three of them must be words a puzzle teaches already, as the app has no meaning for others. a or an has to be right |

What makes it useful. Go through all of it, and leave out what doesn't fit:

| # | What | Where |
|---|---|---|
| 6 | Everyday answers it can clue: "Redact" for EDIT. Each can stand in for the other in a sentence | `data/pairs.tsv`: `WORD⇥ANSWER ANSWER`. An answer not in the list yet needs a line in `curated` |
| 7 | Phrases it means: GET EVEN, for Retaliate. People really say it, same part of speech, and written as more than one word | `data/phrases.txt`: `PHRASE \| WORD` |
| 8 | Its other endings, and other kinds of word with the same meaning (ENIGMATIC, for ENIGMA). Solving one teaches the main word. Never its opposite, as the card shows the main word's meaning | `data/inflections.tsv`. `vocab_check.py WORD` names the endings it finds. Another kind of word needs a clue of its own in `curated`, and must not count by itself |
| 9 | The pairs of 6 in another form: "Chortled" for LAUGHED | `data/pairs_inflected.tsv`, also named by `vocab_check.py`, once 6 is in |
| 10 | "Like:" on its card, if 6 gave it nothing | `data/like.tsv`, everyday words only |
| 11 | Same word as another part of speech | `data/related.txt` |
| 12 | Near synonyms, never offered against each other | `data/synonyms.txt`, and for a close pair what sets them apart in `data/apart.tsv` |
| 13 | Scenes it could be in a story of | `data/scenes.txt` |
| 14 | An everyday word of the same origin, if it truly has one | `data/hooks.txt` |
| 15 | Other right answers to its clue, of the same length | `data/fair.txt` |

Then:

16. **Have it checked by someone who didn't write it**: rarity, sentences, pairs and phrases, then the clues by blind
    solvers. See "Readers" below. Until its clue is measured, a word gets into no new puzzle and no puzzle built on the
    device.
17. **Puzzles there are already.** Publish and read what is refused. The word may already be an answer, or the clue
    to one, and starts to count there at once:
    - `X is the clue for Y, but isn't collected`: put `"v": {"Y": "X"}` in that puzzle, or give Y another clue
    - `is it a form of X?`: in `data/forms.txt`, or under `[not]` there if the meaning is another
    - `Easy with rare words`: another clue if it is only a clue, otherwise a new puzzle
    - a clue that is only a blank, or a word that now comes twice in the starters or a pack.
18. `python3 check_all.py` for the sold packs, which publishing doesn't look at.
19. `vocab_check.py WORD`: it should lack nothing. Then "Before it is done".

## Dropping

1. **`vocab_check.py WORD` first**, while it still counts, and keep the list: every puzzle, story, phrase and sentence
   that has it.
2. Add it at the **end of `data/not_sat.txt`**, below `# Once taught.`, under a comment with the reason. That one line
   stops it from counting: it isn't starred, taught, quizzed or counted any more, and its pairs and endings stop
   working by themselves. Don't delete it from `extra_sat.tsv`, `curated` or `levels.txt`: it may stay a good everyday
   answer, and the word can come back by taking this line out.
3. `data/phrases.txt`: take out its phrases, or give them to a word that means the same. This doesn't happen by itself,
   and a phrase left there goes on teaching the word. If a puzzle has the phrase, the puzzle has to change first.
4. Its everyday life: as an answer it now needs an easy clue, and if it was only ever vocabulary, a look at its rating.
5. Publish, and mend what is refused:
   - `Y can't teach X`: take X out of `v` in that puzzle, and give Y another clue
   - `the story ...: X isn't in the puzzle`: take the asterisks off, or write the sentence again. A story needs two
     marked words, one of them in its last paragraph
   - `Medium without a rare word`, `Hard without a phrase`: that word was what made the level
   - `is locked`: clues may change with `--unlock`. Never the grid of a daily that is out. See the README.
6. `python3 check_all.py`: also says which puzzles now teach too few words.
7. Sentences that had it as a wrong meaning may be short of one: the list of step 1 names them.
8. `python3 vocab_check.py` once more: nothing should be "left behind".

Players who have the word keep it in their save, and the app stops showing and counting it (`isDropped`). Their
number of words goes down by one, so don't drop words lightly. `once_taught.txt` is kept by publishing; leave it alone.

**A meaning that changes** is like a new word: clue, both sentences, pairs, phrases and stories must still fit it.
**A rarity that changes** can break the level of puzzles: publish and run `check_all.py`.

## What a word is worth to a puzzle

`make_puzzles.py` and `fill.cpp` decide what goes in by these. They follow from the lists, so there is nothing to set.

| | |
|---|---|
| Chosen beforehand (`plan_puzzles.py`) | +6 |
| Vocabulary, and phrases that mean some | +3 |
| Another ending of vocabulary (11x11 and up), and everyday words that vocabulary can clue | +1.5 |
| Good everyday words | 0 |
| Worn | −3, or −6 for the most worn |
| Weak | −6 |
| Bad | −12 |

Vocabulary in five puzzles already counts as worn, and a new one is worth most when a set is chosen (`met.py`).

## Readers

Whoever wrote something can't see what is wrong with it. Ask the owner before starting agents for this, and say so
plainly when something went in unchecked. Each works alone, reads only its own file, looks nothing up, and isn't told
what others said.

- **Blind solvers**, for clues. `cold.py --ask DIR --batches N --words FILE` writes `DIR/q1.txt` and so on, about 800
  clues each at most. They write `a1.txt`: `NUMBER. ANSWER PERCENT OTHER,OTHER`. "With no letters filled in, write the
  answer you would put, what percent of ordinary adult solvers would write exactly that, and up to three others of
  that length that fit." Then `cold.py --read DIR`. Puzzles built on the device take a vocabulary
  clue from 30% and an everyday one from 62% (`build_bank.py`). Write a looser one again, and ask again.
- **Rarity**: words with their meanings. "Out of 100 good American 16-year-olds, how many could say roughly what it
  means, asked cold? Recognizing a word isn't knowing it." Three readers, and the middle one counts.
- **Pairs and phrases**: with the meaning we teach. "Could it replace the word in a natural sentence: same part of
  speech, same form, same object? Is it the sense we teach? Do people say it?" Only the faults come back.
- **Sentences**: with the answer hidden. "Which of these could fit?" Any that could, besides the word, comes out.

## Before it is done

    python3 publish_puzzles.py            # writes the corpus and the bank
    python3 check_all.py                  # nothing new in it: compare with before
    python3 vocab_check.py
    cd .. && npx tsc --noEmit && npm test
    ONLY=WORD npx tsx --tsconfig tsconfig.json scripts/unbuildable.ts   # of 8 letters and up, once a puzzle teaches it

Then the private preview, a commit and a push. If a sold puzzle changed, its pack files too (`pack_pools.py`). Tell the
owner which words went in or out, what is untested, and that the live site needs a deploy.
