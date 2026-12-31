import type { PuzzleCompletion } from '@/types/models';

/** Starters to solve before the daily leads: the first ones are 7 by 7, and a daily is 11 by 11. */
export const WARM_UP = 3;

/** Still finding their feet: only starters so far, and few of those. Someone who has solved
 *  anything else has shown they don't need it. */
export const warmingUp = (solves: Pick<PuzzleCompletion, 'puzzleId'>[]): boolean =>
  solves.length < WARM_UP && solves.every((c) => c.puzzleId.startsWith('starter-'));
