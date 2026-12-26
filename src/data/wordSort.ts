import type { CollectedWord } from '@/types/models';
import { TIERS } from './retention';

/** Ways to order the collection. Newest is the default: people come here from a
 *  puzzle, to look at what they just picked up. */
export const WORD_SORTS = {
  newest: 'Newest first',
  az: 'A to Z',
  least: 'Least known first',
  best: 'Best known first',
} as const;
export type WordSort = keyof typeof WORD_SORTS;

const level = (w: CollectedWord) => TIERS.indexOf(w.mastery);
const byName = (a: CollectedWord, b: CollectedWord) => a.word.localeCompare(b.word);

const COMPARE: Record<WordSort, (a: CollectedWord, b: CollectedWord) => number> = {
  newest: (a, b) => Date.parse(b.collectedAt) - Date.parse(a.collectedAt),
  az: byName,
  least: (a, b) => level(a) - level(b),
  best: (a, b) => level(b) - level(a),
};

/** Ties are alphabetical, so the order never looks arbitrary. */
export const sortWords = (words: CollectedWord[], by: WordSort): CollectedWord[] =>
  [...words].sort((a, b) => COMPARE[by](a, b) || byName(a, b));
