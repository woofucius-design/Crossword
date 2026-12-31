import type { CollectedWord } from '@/types/models';
import { RARITIES, rarityOf } from './rarity';
import { TIERS } from './retention';

/** By the name it is shown under. Sorting any finer looks like a mistake: two words
 *  marked Rare are equally rare to anyone reading the list. */
const rank = (word: string): number => {
  const rarity = rarityOf(word);
  return rarity ? RARITIES.indexOf(rarity) : RARITIES.length;
};

/** Ways to order the collection. Newest is the default: people come here from a
 *  puzzle, to look at what they just picked up. */
export const WORD_SORTS = {
  newest: 'Newest first',
  az: 'A to Z',
  least: 'Least known first',
  best: 'Best known first',
  rarest: 'Rarest first',
} as const;
export type WordSort = keyof typeof WORD_SORTS;

const level = (w: CollectedWord) => TIERS.indexOf(w.mastery);
const NONE: ReadonlySet<string> = new Set();
const byName = (a: CollectedWord, b: CollectedWord) => a.word.localeCompare(b.word);

/** What it is called after another: "Rarest first, then newest". */
export const THEN: Record<WordSort, string> = {
  newest: 'newest',
  az: 'A to Z',
  least: 'least known',
  best: 'best known',
  rarest: 'rarest',
};

type Compare = (a: CollectedWord, b: CollectedWord) => number;

const COMPARE: Record<Exclude<WordSort, 'newest'>, (a: CollectedWord, b: CollectedWord) => number> = {
  az: byName,
  least: (a, b) => level(a) - level(b),
  best: (a, b) => level(b) - level(a),
  rarest: (a, b) => rank(a.word) - rank(b.word),
};

/** Words from one solve are equally new, though a few milliseconds apart. */
function byNewest(words: CollectedWord[]): Compare {
  const solve = (w: CollectedWord) => `${w.puzzleId} ${w.collectedAt.slice(0, 10)}`;
  const at = new Map<string, number>();
  for (const w of words) at.set(solve(w), Math.max(at.get(solve(w)) ?? 0, Date.parse(w.collectedAt)));
  return (a, b) => at.get(solve(b))! - at.get(solve(a))!;
}

/**
 * In the order asked for, and where words tie, in the order they were in before: rarest
 * first after newest first is the newest of the rarest at the top. `before` is the
 * sorts used until now, latest first. In the end it is alphabetical. `learned` are the mastered
 * words that were learned here, which are the best known of all.
 */
export function sortWords(
  words: CollectedWord[], by: WordSort, before: WordSort[] = [], learned: ReadonlySet<string> = NONE,
): CollectedWord[] {
  const here = (w: CollectedWord) => Number(learned.has(w.word));
  const newest = byNewest(words);
  const chain = [by, ...before].map((s): Compare => {
    if (s === 'newest') return newest;
    if (s === 'best') return (a, b) => COMPARE.best(a, b) || here(b) - here(a);
    if (s === 'least') return (a, b) => COMPARE.least(a, b) || here(a) - here(b);
    return COMPARE[s];
  });
  return [...words].sort((a, b) => {
    for (const compare of chain) {
      const d = compare(a, b);
      if (d !== 0) return d;
    }
    return byName(a, b);
  });
}

/** The sorts to remember once `next` is chosen. A to Z leaves no ties, so nothing from
 *  before it matters. */
export const sortsBefore = (next: WordSort, now: WordSort, before: WordSort[] = []): WordSort[] => {
  const all = [now, ...before].filter((s) => s !== next);
  const az = all.indexOf('az');
  return (az < 0 ? all : all.slice(0, az + 1)).slice(0, 4);
};
