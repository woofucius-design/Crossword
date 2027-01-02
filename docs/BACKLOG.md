# Backlog

Agreed, but waiting behind other work.

## Fewer common words for players who know them

Every card now lets a player say "I already knew it", or that they don't know a Strong word well. When someone
says so of common words again and again, or gets them all on sight, the rest of that level could start higher
for them, so that the word list can take in easier words for newer players without slowing down the others.

## A puzzle built round ACQUIESCE or DEJECTION

It mostly can't be: its Q falls where an everyday word would need one in the middle. PIQUE would do it, once
its clue has been tried on blind solvers and the app teaches it. ANTEDATE and APERTURE fail about one time in
three. Until then a regular puzzle can still master them. `scripts/unbuildable.ts` finds such words.

DEJECTION has the same trouble with its J. Each can still be mastered in an ordinary puzzle that has it.

## Better wrong answers for the newest words

`python3 puzzle-pipeline/vocab_check.py` lists them.

About 220 of the words that came back have fewer than three wrong meanings chosen for their quiz sentence that
the app can show, as it only knows the meaning of words it teaches. The rest are picked at random, which makes
the right one easier to spot.

## A phrase that still teaches EMIT

EMIT was dropped, but `data/phrases.txt` still has a phrase for it that a puzzle uses: `vocab_check.py EMIT`. That
puzzle needs another phrase, or the phrase another word, before packs go on sale.
