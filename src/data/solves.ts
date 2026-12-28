import type { PuzzleCompletion } from '@/types/models';
import { getPuzzle, packs } from './puzzles';
import { gridOf } from './savedGames';

/**
 * Whether a solve is of the puzzle that has that id today. An id is only a
 * place: "expert-8" can be given another grid, and someone who solved the old
 * one hasn't seen it. Solves from before grids were noted get the benefit of
 * the doubt.
 */
export function isCurrent(c: PuzzleCompletion): boolean {
  // Expert 7 and up came after grids were noted, so an unmarked one is a sample
  // that once sat in its place.
  if (!c.grid) return !/^expert-([7-9]|\d\d)/.test(c.puzzleId);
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
 * Solves of pack puzzles, each under the number its puzzle has today. Adding one to
 * the middle of a pack moves the rest along, and a solve goes with its puzzle, not
 * with the place. Returns what it was given when there is nothing to move.
 */
export function followed(completions: PuzzleCompletion[]): PuzzleCompletion[] {
  const lost = completions.filter((c) => c.puzzleId.startsWith('pack-') && c.grid && !isCurrent(c));
  if (lost.length === 0) return completions;
  const at = new Map(packs().flat().map((id) => [gridOf(getPuzzle(id)), id]));
  const settled = new Set(completions.filter((c) => !lost.includes(c)).map((c) => c.puzzleId));
  const moves = new Map(lost.flatMap((c) => {
    const id = at.get(c.grid!);
    return id && !settled.has(id) ? [[c, id] as const] : [];
  }));
  if (moves.size === 0) return completions;
  return completions.map((c) => (moves.has(c) ? { ...c, puzzleId: moves.get(c)! } : c));
}
