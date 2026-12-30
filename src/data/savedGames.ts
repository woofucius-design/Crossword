import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Games } from '@/account/progress';
import type { Puzzle, SavedGame } from '@/types/models';
import { expertIds, getPuzzle, packs } from './puzzles';

/**
 * Unfinished puzzles, one storage key per puzzle. Kept apart from AppStore so
 * a keystroke writes one small record instead of the whole app state.
 */
const PREFIX = 'lexicon.game.v2.';
/** Puzzles finished or cleared here, and when, for the other devices of an account. */
const GONE = 'lexicon.games.gone.v1';

/** Told when games changed by themselves: `ids` of the ones another device had played
 *  since, or none when it was only this one being put down. */
type Listener = (ids: string[]) => void;
const listeners = new Set<Listener>();
export function onGames(f: Listener): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}
const tell = (ids: string[]) => listeners.forEach((f) => f(ids));
/** A puzzle was left part way, or finished: a good time to save it to an account. */
export const putDown = () => tell([]);

/** What is being cleared is somebody else's. Nothing may read it in the meantime. */
let clearing: Promise<void> = Promise.resolve();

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

/** `at` is when it was last played, which isn't always now: a board that is only being
 *  put away mustn't look later than one another device has gone on with. */
export function saveGame(id: string, game: SavedGame, at = Date.now()): void {
  AsyncStorage.setItem(PREFIX + id, JSON.stringify({ ...game, at })).catch(() => {});
}

export function clearGame(id: string): void {
  void (async () => {
    // Nothing was kept, so there is nothing to say of it.
    if (!(await AsyncStorage.getItem(PREFIX + id))) return;
    await AsyncStorage.removeItem(PREFIX + id);
    await noteGone({ [id]: Date.now() });
  })().catch(() => {});
}

const readGone = async (): Promise<Record<string, number>> => {
  try {
    return (JSON.parse((await AsyncStorage.getItem(GONE)) ?? '{}') as Record<string, number>) ?? {};
  } catch {
    return {};
  }
};
const noteGone = async (more: Record<string, number>) =>
  AsyncStorage.setItem(GONE, JSON.stringify({ ...(await readGone()), ...more }));

/** Everything part way here, for an account. The keystrokes stay behind: they are long,
 *  and only for the report on a solve. */
export async function allGames(): Promise<Games> {
  await clearing;
  const out: Games = Object.fromEntries(Object.entries(await readGone()).map(([id, at]) => [id, { at }]));
  for (const id of await gamesInProgress()) {
    try {
      const { trace, attempt, ...game } = JSON.parse((await AsyncStorage.getItem(PREFIX + id))!) as SavedGame;
      out[id] = { at: game.at ?? 1, game };
    } catch {
      // not one we can read
    }
  }
  return out;
}

/** Takes in what an account has that was played later than the copy here. */
export async function takeGames(games: Games): Promise<void> {
  const here = await allGames();
  const newer = Object.entries(games).filter(([id, g]) => g.at > (here[id]?.at ?? 0));
  if (newer.length === 0) return;
  for (const [id, g] of newer) {
    if (g.game) await AsyncStorage.setItem(PREFIX + id, JSON.stringify({ ...g.game, at: g.at }));
    else await AsyncStorage.removeItem(PREFIX + id);
  }
  const gone = await readGone();
  for (const [id, g] of newer) {
    if (g.game) delete gone[id];
    else gone[id] = g.at;
  }
  await AsyncStorage.setItem(GONE, JSON.stringify(gone));
  tell(newer.map(([id]) => id));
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
export function clearAllGames(): Promise<void> {
  clearing = (async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      await AsyncStorage.multiRemove([GONE, ...keys.filter((k) => k.startsWith(PREFIX))]);
    } catch {
      // nothing to clear
    }
  })();
  return clearing;
}
