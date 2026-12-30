import type { Puzzle, PuzzleWord } from '@/types/models';
import { clueOrder, isWordFilled, keyOf, wordCells, type Letters } from './logic';

/**
 * "Vocab first": where to go next for someone who wants the starred words before the rest.
 *
 * It goes only by which squares are filled, never by whether they are right, or where it
 * sent them would tell. And it brings a word back only when there is a new chance at it:
 * a tester got 39% of four- and five-letter answers at first look with no letters in, 46%
 * with one that wasn't the first, 66% with two of those and 67% with only the first.
 */

/** The letters a clue had when they last left it, "A..E", by word. */
export type Seen = Record<string, string>;

export const patternOf = (w: PuzzleWord, letters: Letters): string =>
  wordCells(w).map((c) => letters[keyOf(c)] ?? '.').join('');

export type Chance = 'unseen' | 'real' | 'small' | 'none';

/** What a word has gained since `was`: its first letter or two others make a real chance. */
export function chanceSince(was: string | undefined, now: string): Chance {
  if (was === undefined) return 'unseen';
  const gained = [...now].map((ch, i) => ch !== '.' && was[i] === '.');
  const n = gained.filter(Boolean).length;
  return gained[0] || n >= 2 ? 'real' : n === 1 ? 'small' : 'none';
}

const share = (pattern: string) => [...pattern].filter((ch) => ch !== '.').length / pattern.length;

/**
 * The clue to go to after `from`, or undefined when no starred word is left to fill and
 * the usual order will do. `letters` leaves out those a check has marked wrong.
 *
 *   1. a starred word not seen yet, in the order of the clues
 *   2. one with a real new chance, a new first letter before anything else
 *   3. a clue that crosses one: for a first letter if it can, then for as many as it can
 *   4. a starred word with a single new letter
 *   5. any other clue not seen, or with new letters
 */
export function nextForVocab(p: Puzzle, letters: Letters, seen: Seen, from?: string): PuzzleWord | undefined {
  const order = clueOrder(p);
  const open = order.filter((w) => !isWordFilled(w, letters));
  const starred = open.filter((w) => w.isSATVocab);
  if (starred.length === 0) return undefined;

  const now = new Map(open.map((w) => [w.id, patternOf(w, letters)]));
  const chance = (w: PuzzleWord) => chanceSince(seen[w.id], now.get(w.id)!);
  const others = starred.filter((w) => w.id !== from);

  const unseen = others.find((w) => chance(w) === 'unseen');
  if (unseen) return unseen;

  const gotFirst = (w: PuzzleWord) => seen[w.id]?.[0] === '.' && now.get(w.id)![0] !== '.';
  /** The best first, and between equals the order of the clues. */
  const best = (list: PuzzleWord[], ...by: ((w: PuzzleWord) => number)[]) =>
    [...list].sort((a, b) => by.reduce((d, f) => d || f(b) - f(a), 0))[0] as PuzzleWord | undefined;

  const real = best(others.filter((w) => chance(w) === 'real'), (w) => Number(gotFirst(w)), (w) => share(now.get(w.id)!));
  if (real) return real;

  // Gaps in the starred words, the one they are on included, and whether each is a first letter.
  const gaps = new Map<string, { first: number; any: number }>();
  for (const w of starred) {
    wordCells(w).forEach((c, i) => {
      const k = keyOf(c);
      if (letters[k]) return;
      const g = gaps.get(k) ?? { first: 0, any: 0 };
      gaps.set(k, { first: g.first + Number(i === 0), any: g.any + 1 });
    });
  }
  const gives = (w: PuzzleWord, what: 'first' | 'any') =>
    wordCells(w).reduce((n, c) => n + (gaps.get(keyOf(c))?.[what] ?? 0), 0);
  const rest = open.filter((w) => !w.isSATVocab && w.id !== from && chance(w) !== 'none');
  const helper = best(
    rest.filter((w) => gives(w, 'any') > 0),
    (w) => gives(w, 'first'),
    (w) => gives(w, 'any'),
    (w) => share(now.get(w.id)!),
  );
  return helper ?? others.find((w) => chance(w) === 'small') ?? rest[0];
}
