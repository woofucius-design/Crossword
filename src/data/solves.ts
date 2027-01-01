import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import { expertIds, getPuzzle, packs } from './puzzles';
import { gridOf } from './savedGames';

/**
 * Whether a solve is of the puzzle that has that id today. An id is only a
 * place: "expert-8" can be given another grid, and someone who solved the old
 * one hasn't seen it. Solves from before grids were noted get the benefit of
 * the doubt.
 */
export function isCurrent(c: PuzzleCompletion): boolean {
  // The Expert shelf has been put in another order since, so an unmarked one can't be
  // placed by its number. followed() knows the first six.
  if (!c.grid) return !c.puzzleId.startsWith('expert-');
  const puzzle = getPuzzle(c.puzzleId);
  return puzzle.id !== c.puzzleId || gridOf(puzzle) === c.grid;
}

/** Moves a solve of a replaced grid aside. It still counts for streaks and
 *  totals, but no longer answers to the id. */
export const setAside = (c: PuzzleCompletion): PuzzleCompletion => ({
  ...c,
  puzzleId: `${c.puzzleId}@${c.grid}`,
});

/**
 * The solve in which a word was first met, if it was finished. A word remembers only the
 * place of its puzzle, and the puzzle there may have been replaced since, so it is the
 * first solve at that place to end after the word was collected.
 */
export const solveOf = (w: CollectedWord, solves: PuzzleCompletion[]): PuzzleCompletion | undefined =>
  solves
    .filter((c) => c.puzzleId.split('@')[0] === w.puzzleId && Date.parse(c.completedAt) >= Date.parse(w.collectedAt))
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))[0];

/** Whether a word was first met in the puzzle being solved now, which so far has no
 *  solve. Meeting it isn't also a review of it. */
export const isFirstMeeting = (w: CollectedWord, puzzleId: string, solves: PuzzleCompletion[]): boolean =>
  w.puzzleId === puzzleId && !solveOf(w, solves);

/** The grids that were Expert 1 to 6 before solves said which grid they were of. */
const FIRST_EXPERTS = ['m4dya5', '11taf8c', 'qqzt79', '19riye2', '10tt0rg', 'jols88'];

/**
 * Solves of pack and Expert puzzles, each under the number its puzzle has today. Adding
 * one to the middle moves the rest along, and a solve goes with its puzzle, not with
 * the place. Samples ("extra-5") end up in packs, and take their solve along. Returns what it was given when there is nothing to move.
 */
export function followed(completions: PuzzleCompletion[]): PuzzleCompletion[] {
  const gridFor = (c: PuzzleCompletion) =>
    c.grid ?? FIRST_EXPERTS[Number(/^expert-([1-6])$/.exec(c.puzzleId)?.[1]) - 1];
  // Out of place, or numbered past the end since the shelf got shorter.
  const lost = completions.filter(
    (c) => /^(pack|expert|extra)-[\d-]+$/.test(c.puzzleId) && gridFor(c) && (!isCurrent(c) || getPuzzle(c.puzzleId).id !== c.puzzleId),
  );
  if (lost.length === 0) return completions;
  const at = new Map([...packs().flat(), ...expertIds()].map((id) => [gridOf(getPuzzle(id)), id]));
  const settled = new Set(completions.filter((c) => !lost.includes(c)).map((c) => c.puzzleId));
  const moves = new Map(lost.flatMap((c) => {
    const id = at.get(gridFor(c)!);
    return id && !settled.has(id) ? [[c, id] as const] : [];
  }));
  if (moves.size === 0) return completions;
  return completions.map((c) => (moves.has(c) ? { ...c, puzzleId: moves.get(c)!, grid: gridFor(c) } : c));
}
