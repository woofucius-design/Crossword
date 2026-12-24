import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedGame } from '@/types/models';

/**
 * Unfinished puzzles, one storage key per puzzle. Kept apart from AppStore so
 * a keystroke writes one small record instead of the whole app state.
 */
const PREFIX = 'lexicon.game.v2.';

export async function loadGame(id: string): Promise<SavedGame | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + id);
    return raw ? (JSON.parse(raw) as SavedGame) : null;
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
