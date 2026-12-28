import AsyncStorage from '@react-native-async-storage/async-storage';
import { mergeProgress, parseProgress, type Progress } from '@/account/progress';
import { TIERS } from '@/data/retention';

/**
 * Looks after the one record everything a player has earned is in.
 *
 * A tester's was lost once: it couldn't be read when the app opened, so they looked
 * like a new player, and the empty state was then saved over it. So an empty start is
 * never trusted to replace what is stored, and there is always an older copy.
 */
/** From the app's first name. It has to stay: it is where everyone's progress is. */
export const STORAGE_KEY = 'lexicon.appstate.v1';
const BACKUP_KEY = 'lexicon.appstate.backup';
const BROKEN_KEY = 'lexicon.appstate.broken';
const RESTORED_KEY = 'lexicon.restored';

type Saved = Partial<Progress> & Record<string, unknown>;

/** Whether there is anything in it to lose. */
export const holdsProgress = (s: Saved | null | undefined): boolean =>
  (Array.isArray(s?.completions) && s.completions.length > 0) ||
  (Array.isArray(s?.collectedWords) && s.collectedWords.length > 0);

async function read(key: string): Promise<{ raw: string; saved: Saved } | null> {
  const raw = await AsyncStorage.getItem(key).catch(() => null);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Saved;
    return saved && typeof saved === 'object' ? { raw, saved } : null;
  } catch {
    // Kept for someone to look at. The next save would write over it.
    await AsyncStorage.setItem(BROKEN_KEY, raw).catch(() => {});
    return null;
  }
}

/** What was saved, or the older copy when that is missing, broken or empty. */
export async function loadSaved(today: string): Promise<Saved | null> {
  const main = await read(STORAGE_KEY);
  const older = await read(BACKUP_KEY);
  if (main && holdsProgress(main.saved)) {
    // Once a day, as it was before today's changes.
    if (older?.saved.backedUpOn !== today) {
      await AsyncStorage.setItem(BACKUP_KEY, JSON.stringify({ ...main.saved, backedUpOn: today })).catch(() => {});
    }
    return main.saved;
  }
  if (older && holdsProgress(older.saved)) return { ...older.saved, ...(main && { settings: main.saved.settings ?? older.saved.settings }) };
  return main?.saved ?? null;
}

/** For the first save after an empty start: progress that turns out to be stored
 *  after all, or null when there really is none. */
export async function foundSince(): Promise<Saved | null> {
  const main = await read(STORAGE_KEY);
  return main && holdsProgress(main.saved) ? main.saved : null;
}

/** Someone chose to start over, or another person's progress is moving in. */
export const forgetCopies = (): void => {
  AsyncStorage.multiRemove([BACKUP_KEY, BROKEN_KEY]).catch(() => {});
};

/** Both, and for a word in both whichever level is higher. */
export function together(a: Progress, b: Progress): Progress {
  const level = new Map(a.collectedWords.map((w) => [w.word, w]));
  const merged = mergeProgress(a, b);
  const other = new Map(b.collectedWords.map((w) => [w.word, w]));
  return {
    ...merged,
    collectedWords: merged.collectedWords.map((w) => {
      const best = [level.get(w.word), other.get(w.word)]
        .filter((x) => !!x)
        .sort((x, y) => TIERS.indexOf(y!.mastery) - TIERS.indexOf(x!.mastery))[0]!;
      return { ...w, mastery: best.mastery, retention: best.retention, doubt: best.doubt, missed: best.missed };
    }),
  };
}

/**
 * Progress handed back by the page the app runs in, once: how a tester's was returned.
 * Null when there is none, or they have it already.
 */
export async function handedBack(): Promise<{ progress: (now: Progress) => Progress; done: () => void } | null> {
  const given = (globalThis as { __RESTORE?: { id: string; state: unknown } }).__RESTORE;
  if (!given) return null;
  const had = await AsyncStorage.getItem(RESTORED_KEY).catch(() => null);
  if (had?.split(',').includes(given.id)) return null;
  return {
    progress: (now) => together(now, parseProgress(given.state, now)),
    done: () => void AsyncStorage.setItem(RESTORED_KEY, [had, given.id].filter(Boolean).join()).catch(() => {}),
  };
}
