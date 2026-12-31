import type { Evidence, PuzzleWord } from '@/types/models';
import { helpHad, howSolved, lettersGiven } from './evidence';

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

/** What made it hard, in the words of rarity.ts. An everyday word is only here
 *  for its clue. */
export const LEVEL_NAME: Record<number, string> = { 1: 'sly clue', 2: 'sly clue', 3: 'uncommon', 4: 'rare', 5: 'rare' };

/** Below this a solve was good, but nothing to stop the show for. */
const WORTH_SAYING = 11;
/** An everyday word needs to be this long, on top of a sly clue and no letters. */
const LONG = 8;

/**
 * How surprising it was to get a word: mostly how hard the word is and its clue,
 * then how long, then how little there was to go on. A long everyday word with a
 * plain clue is no feat.
 */
const surprise = (w: PuzzleWord, help: number, sight: boolean, sly: boolean) =>
  3 * (w.level - 1) + (sly ? 3 : 0) + 0.7 * w.length + (sight ? 2 : 0) - 0.5 * help;

/** Best first. Empty when nothing stood out, or when the game was confirming
 *  words as they went in. */
export function bestWords(
  words: PuzzleWord[],
  e: Evidence,
  aided: boolean,
  expert = false,
): BestWord[] {
  if (aided) return [];
  return words
    .map((w) => {
      const how = howSolved(w, e);
      const given = lettersGiven(w, e);
      const sly = !w.plain && ((expert && !!w.expertClue) || !!w.sly);
      return { w, how, given, sly, score: surprise(w, helpHad(w, e), how === 'sight' && given <= 1, sly) };
    })
    .filter(({ w, how, given, sly, score }) =>
      // Three letters is crossword filler, however rare.
      w.length > 3 && (how === 'sight' || how === 'cold') && given <= w.length / 3 && score >= WORTH_SAYING &&
      (w.level > 2 || (sly && given === 0 && w.length >= LONG)))
    .sort((a, b) => b.score - a.score)
    .map(({ w, given }) => ({
      id: w.id, word: w.phrase ?? w.answer, vocab: w.vocab,
      clue: (expert && w.expertClue) || w.clue,
      length: w.length, given, level: w.level,
    }));
}

/** "straight from the clue", or how much was already there. */
export const helpGiven = (given: number): string =>
  given === 0 ? 'straight from the clue' : `with only ${given === 1 ? 'one' : given} already there`;
