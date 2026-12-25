import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Puzzle, SavedGame } from '@/types/models';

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
  AsyncStorage.setItem(PREFIX + id, JSON.stringify(game)).catch(() => {});
}

export function clearGame(id: string): void {
  AsyncStorage.removeItem(PREFIX + id).catch(() => {});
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

/** For logging out of a shared computer. */
export async function clearAllGames(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
  } catch {
    // nothing to clear
  }
}
