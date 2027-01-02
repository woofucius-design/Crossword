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

/** How much of a hint the letters in it are. The first is worth two others. */
const hint = (pattern: string) => [...pattern].reduce((n, ch, i) => n + (ch === '.' ? 0 : i === 0 ? 2 : 1), 0);
const share = (pattern: string) => [...pattern].filter((ch) => ch !== '.').length / pattern.length;

/**
 * The clue to go to after `from`, or undefined when no starred word is left to fill and
 * the usual order will do. `letters` leaves out those a check has marked wrong.
 *
 *   1. the starred word with the most of a hint in it, if they haven't read it or it has a real
 *      new chance; so the blank ones come in the order of the clues, and any that gets a letter
 *      goes ahead, but one they have tried waits for its first letter or two others
 *   2. a clue that crosses one: for a first letter if it can, then for as many as it can
 *   3. a starred word they have tried, with a single new letter
 *   4. any other clue not seen, or with new letters
 *
 * A word with letters in is the easier one, and the one that can't wait. Starred words give each
 * other the same number of letters in any order. In the order of the clues the Downs would get
 * them all, and a strong player would find them mostly filled in and get no credit.
 */
export function nextForVocab(p: Puzzle, letters: Letters, seen: Seen, from?: string): PuzzleWord | undefined {
  const order = clueOrder(p);
  const open = order.filter((w) => !isWordFilled(w, letters));
  const starred = open.filter((w) => w.isSATVocab);
  if (starred.length === 0) return undefined;

  const now = new Map(open.map((w) => [w.id, patternOf(w, letters)]));
  const chance = (w: PuzzleWord) => chanceSince(seen[w.id], now.get(w.id)!);
  /** The best first, and between equals the order of the clues. */
  const best = (list: PuzzleWord[], ...by: ((w: PuzzleWord) => number)[]) =>
    [...list].sort((a, b) => by.reduce((d, f) => d || f(b) - f(a), 0))[0] as PuzzleWord | undefined;

  const others = starred.filter((w) => w.id !== from);

  const star = best(
    others.filter((w) => chance(w) === 'unseen' || chance(w) === 'real'),
    (w) => hint(now.get(w.id)!),
    (w) => Number(chance(w) === 'unseen'),
    (w) => share(now.get(w.id)!),
  );
  if (star) return star;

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
