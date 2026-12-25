import type { Evidence, PuzzleWord } from '@/types/models';
import { howSolved } from './evidence';
import { keyOf, wordCells } from './logic';

/** The answer most worth being proud of. */
export interface BestWord {
  id: string;
  /** As it is written, with its spaces if it is a phrase. */
  word: string;
  /** The SAT word it teaches, if any. */
  vocab?: string;
  clue: string;
  length: number;
  /** Letters already there from crossing words. */
  given: number;
  level: number;
}

/** What to call a word of this difficulty. Easier ones are never singled out. */
export const LEVEL_NAME: Record<number, string> = { 3: 'tricky', 4: 'hard', 5: 'rare' };

/** Below this a solve was good, but nothing to stop the show for. */
const WORTH_SAYING = 11;

/**
 * How surprising it was to get a word: mostly how hard the word is, then how
 * long, then how little there was to go on. A long everyday word is no feat.
 */
const surprise = (w: PuzzleWord, given: number, sight: boolean) =>
  3 * (w.level - 1) + 0.7 * w.length + (sight ? 2 : -0.3 * given);

/** Best first. Empty when nothing stood out, or when the game was confirming
 *  words as they went in. */
export function bestWords(words: PuzzleWord[], e: Evidence, aided: boolean): BestWord[] {
  if (aided) return [];
  return words
    .map((w) => {
      const how = howSolved(w, e);
      const given = wordCells(w).filter((c) => e.via[keyOf(c)] !== w.direction).length;
      return { w, how, given, score: surprise(w, given, how === 'sight') };
    })
    .filter(({ w, how, score }) =>
      // Three letters is crossword filler, however rare.
      w.level > 2 && w.length > 3 && (how === 'sight' || how === 'cold') && score >= WORTH_SAYING)
    .sort((a, b) => b.score - a.score)
    .map(({ w, given }) => ({
      id: w.id, word: w.phrase ?? w.answer, vocab: w.vocab, clue: w.clue,
      length: w.length, given, level: w.level,
    }));
}

/** "straight from the clue", or how much was already there. */
export const helpGiven = (given: number): string =>
  given === 0 ? 'straight from the clue' : `with only ${given === 1 ? 'one' : given} already there`;
