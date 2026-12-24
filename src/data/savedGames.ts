import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedGame } from '@/types/models';

/**
 * Unfinished puzzles, one storage key per date. Kept apart from AppStore so
 * a keystroke writes one small record instead of the whole app state.
 */
const PREFIX = 'lexicon.game.v1.';

export async function loadGame(date: string): Promise<SavedGame | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + date);
    return raw ? (JSON.parse(raw) as SavedGame) : null;
  } catch {
    return null;
  }
}

export function saveGame(date: string, game: SavedGame): void {
  AsyncStorage.setItem(PREFIX + date, JSON.stringify(game)).catch(() => {});
}

export function clearGame(date: string): void {
  AsyncStorage.removeItem(PREFIX + date).catch(() => {});
}

/** Dates with a puzzle in progress. */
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
