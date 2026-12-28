import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Puzzle, SavedGame } from '@/types/models';
import { expertIds, getPuzzle, packs } from './puzzles';

/**
 * Unfinished puzzles, one storage key per puzzle. Kept apart from AppStore so
 * a keystroke writes one small record instead of the whole app state.
 */
const PREFIX = 'lexicon.game.v2.';

/** Short fingerprint of a grid, so letters are never put into another one. */
export function gridOf(p: Puzzle): string {
  let h = 7;
  for (const row of p.solution) for (const ch of row) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** A saved game that belongs to this grid. The starters were replaced once,
 *  before saves said which grid they were for. */
export const fits = (game: SavedGame, p: Puzzle) =>
  game.grid ? game.grid === gridOf(p) : p.kind !== 'starter';

export async function loadGame(p: Puzzle): Promise<SavedGame | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + p.id);
    const game = raw ? (JSON.parse(raw) as SavedGame) : null;
    return game && fits(game, p) ? game : null;
  } catch {
    return null;
  }
}

export function saveGame(id: string, game: SavedGame): void {
  AsyncStorage.setItem(PREFIX + id, JSON.stringify({ ...game, at: Date.now() })).catch(() => {});
}

export function clearGame(id: string): void {
  AsyncStorage.removeItem(PREFIX + id).catch(() => {});
}

/** Puts games of pack and Expert puzzles under the number their puzzle has today, as
 *  followed() does with solves. */
export async function followGames(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => /^(pack|expert)-/.test(k.slice(PREFIX.length)) && k.startsWith(PREFIX));
    const lost: [key: string, raw: string, grid: string][] = [];
    for (const key of keys) {
      const raw = await AsyncStorage.getItem(key);
      const grid = raw ? (JSON.parse(raw) as SavedGame).grid : undefined;
      const id = key.slice(PREFIX.length);
      const puzzle = getPuzzle(id);
      if (grid && (puzzle.id !== id || gridOf(puzzle) !== grid)) lost.push([key, raw!, grid]);
    }
    if (lost.length === 0) return;
    const at = new Map([...packs().flat(), ...expertIds()].map((id) => [gridOf(getPuzzle(id)), id]));
    // All out before any goes in: two can be trading places.
    await AsyncStorage.multiRemove(lost.map(([key]) => key));
    await AsyncStorage.multiSet(lost.flatMap(([, raw, grid]) => (at.has(grid) ? [[PREFIX + at.get(grid), raw] as [string, string]] : [])));
  } catch {
    // they stay where they are, and open as new
  }
}

/** Ids of puzzles in progress. */
export async function gamesInProgress(): Promise<Set<string>> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    return new Set(
      keys.filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)),
    );
  } catch {
    return new Set();
  }
}

export interface Underway {
  puzzle: Puzzle;
  /** How much of the grid has a letter in it, right or wrong. */
  filled: number;
  at: number;
}

/** After this long it was given up, not put down. The Puzzles tab still has it. */
const STALE = 14 * 86_400_000;

/** Puzzles left part way, the last one played first. */
export async function gamesUnderway(now = Date.now()): Promise<Underway[]> {
  const games = await Promise.all(
    [...(await gamesInProgress())].map(async (id): Promise<Underway | null> => {
      const puzzle = getPuzzle(id);
      // An id from a puzzle no longer here gets today's instead.
      if (puzzle?.id !== id) return null;
      const game = await loadGame(puzzle);
      if (!game || (game.at && now - game.at > STALE)) return null;
      const squares = puzzle.solution.flat().filter((ch) => ch !== '#').length;
      return { puzzle, filled: Object.values(game.letters).filter(Boolean).length / squares, at: game.at ?? 0 };
    }),
  );
  return games.filter((g): g is Underway => !!g).sort((a, b) => b.at - a.at);
}

/** For logging out of a shared computer. */
export async function clearAllGames(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
  } catch {
    // nothing to clear
  }
}
