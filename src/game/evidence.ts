import type { Evidence, Puzzle, PuzzleWord, Solve } from '@/types/models';
import { isWordCorrect, isWordFilled, keyOf, wordAt, wordCells, type Cursor, type Letters } from './logic';

/**
 * How well a player knew a word, read from how they filled it in.
 *
 * Time is left out on purpose: it mostly measures interruptions. What counts
 * is how much of the word they supplied while on its own clue, how often they
 * had to come back to that clue, and whether they first put in something
 * wrong. None of it may be shown before a word is confirmed.
 */
export const noEvidence = (): Evidence => ({ via: {}, looks: {}, missed: [], helped: [] });

const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

/** One look: the player paused on a clue, or typed into it. Coming back
 *  counts again only after looking at another. */
export function lookAt(
  e: Evidence,
  word: PuzzleWord,
  letters: Letters,
  last: string | null,
): Evidence {
  if (last === word.id || isWordFilled(word, letters)) return e;
  const looks = { ...e.looks, [word.id]: (e.looks[word.id] ?? 0) + 1 };
  const early = !e.looks[word.id] && wordCells(word).every((c) => !letters[keyOf(c)]);
  return early ? { ...e, looks, early: add(e.early ?? [], word.id) } : { ...e, looks };
}

/** A wrong letter belongs to the clue it was typed under, not the crossing. One
 *  left over from an answer that also fitted the clue is no mistake: BERATE for
 *  "Insult" shows the clue was understood, and it is typed over letter by letter. */
const ownMistake = (p: Puzzle, w: PuzzleWord, letters: Letters, e: Evidence) =>
  wordCells(w).some((c, i) => {
    const k = keyOf(c);
    return (
      letters[k] &&
      e.via[k] === w.direction &&
      letters[k] !== p.solution[c.row][c.col] &&
      letters[k] !== e.fair?.[w.id]?.[i]
    );
  });

/** Letters typed under the word's own clue. */
const typedIn = (w: PuzzleWord, e: Evidence) =>
  wordCells(w).filter((c) => e.via[keyOf(c)] === w.direction).length;

/**
 * What the player had supplied and how often they had looked, as of the moment
 * the word was first right. Changing a letter afterwards and putting it back
 * from the crossing takes nothing away: they had already answered it.
 */
function credit(w: PuzzleWord, e: Evidence): { typed: number; looks: number | undefined } {
  const first = e.got?.[w.id];
  return first
    ? { typed: Math.max(first[0], typedIn(w, e)), looks: first[1] }
    : { typed: typedIn(w, e), looks: e.looks[w.id] };
}

/** Letters the crossings had supplied by the time it was right. */
export const lettersGiven = (w: PuzzleWord, e: Evidence): number => w.length - credit(w, e).typed;

/** After a letter goes in at `cur`. Retyping what is already there changes
 *  nothing: the crossing that supplied it still did. */
export function noteTyped(
  p: Puzzle,
  e: Evidence,
  cur: Cursor,
  before: Letters,
  letters: Letters,
): Evidence {
  const key = keyOf(cur);
  if (before[key] === letters[key]) return e;
  const next = { ...e, via: { ...e.via, [key]: cur.direction } };
  for (const d of ['across', 'down'] as const) {
    const x = wordAt(p, cur, d);
    if (x && !next.got?.[x.id] && isWordCorrect(x, letters)) {
      next.got = { ...next.got, [x.id]: [typedIn(x, next), next.looks[x.id] ?? 0] };
    }
  }
  const w = wordAt(p, cur, cur.direction);
  const written = w && wordCells(w).map((c) => letters[keyOf(c)] ?? ' ').join('');
  if (w && written && w.fair?.includes(written)) next.fair = { ...next.fair, [w.id]: written };
  // Only a finished word is an answer. Slips fixed on the way don't count.
  return w && isWordFilled(w, letters) && ownMistake(p, w, letters, next)
    ? { ...next, missed: add(next.missed, w.id) }
    : next;
}

export function noteErased(e: Evidence, key: string): Evidence {
  const { [key]: _, ...via } = e.via;
  return { ...e, via };
}

/** After "Check my letters" has pointed out mistakes. */
export function noteChecked(p: Puzzle, e: Evidence, letters: Letters): Evidence {
  const missed = p.words
    .filter((w) => ownMistake(p, w, letters, e))
    .reduce((list, w) => add(list, w.id), e.missed);
  return { ...e, missed };
}

/** Revealed letters are nobody's work, and the clue they were asked on is one
 *  the player couldn't answer. */
export function noteRevealed(e: Evidence, word: PuzzleWord, keys: string[]): Evidence {
  const via = { ...e.via };
  for (const k of keys) delete via[k];
  return { ...e, via, helped: add(e.helped, word.id) };
}

const STEPS: Solve[] = ['struggled', 'partly', 'cold'];

/** `aided` when the game was confirming words as they went in, which lets a
 *  player test guesses. */
export function howSolved(w: PuzzleWord, e: Evidence, aided = false): Solve {
  if (e.helped.includes(w.id)) return 'revealed';
  const { typed, looks: seen } = credit(w, e);
  const own = typed / w.length;
  const early = e.early?.includes(w.id) ? 1 : 0;
  // Every letter came from another word. If the player had also read its clue
  // with letters in, they were asked and didn't have it. Otherwise they weren't
  // asked, and it says nothing, however long the word.
  if (own === 0) return (seen ?? 0) > early ? 'struggled' : 'crossings';
  const looks = seen ?? 1;
  const missed = e.missed.includes(w.id);
  const other = e.fair?.[w.id] !== undefined;
  // Recalled from the clue alone, with at most one letter to go on, and not after
  // thinking of something else that fitted.
  if (!aided && !missed && !other && looks <= 1 && typed >= w.length - 1) return 'sight';
  // Trying a clue with nothing to go on is the hard way, and good practice. If
  // it doesn't come, that look is free: nobody should do better by not trying.
  // Nor is the look that gave a good answer which wasn't this one.
  const spare = early + (other ? 1 : 0);
  const back = Math.max(1, looks - spare);
  const step = own >= 2 / 3 && back <= 1 ? 2 : own >= 1 / 3 && back <= 3 ? 1 : 0;
  return STEPS[Math.max(0, step - (missed ? 1 : 0))];
}
