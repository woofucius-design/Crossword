import type { CollectedWord, Evidence, PuzzleWord } from '@/types/models';
import { daysBetween } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { wasNews, waitsForMorning } from '@/data/retention';
import { howSolved } from './evidence';

/** A word learned here before, and recalled in this puzzle. */
export interface Remembered {
  word: string;
  /** Calendar days since it was first met. */
  days: number;
  /** Seen earlier today, so mastering it has to wait until tomorrow. */
  today: boolean;
  /** Recalled with at most one letter showing, and not the first. */
  sight: boolean;
}

/**
 * The words that came back: ones the player hadn't known when they first met
 * them here, and now answered cold. `before` is their collection as it was when
 * this puzzle was opened.
 */
export function rememberedWords(
  words: PuzzleWord[],
  e: Evidence,
  aided: boolean,
  before: Map<string, CollectedWord>,
  puzzleId: string,
  now: number = Date.now(),
): Remembered[] {
  if (aided) return [];
  return words.flatMap((w) => {
    const had = w.vocab ? before.get(w.vocab) : undefined;
    const how = howSolved(w, e);
    if (!had || had.puzzleId === puzzleId || (how !== 'sight' && how !== 'cold')) return [];
    // Known well already: no surprise that it still is.
    if (had.mastery === 'strong' || had.mastery === 'mastered' || !wasNews(had)) return [];
    const met = localISODate(new Date(had.collectedAt));
    return [{
      word: had.word,
      days: daysBetween(met, localISODate(new Date(now))),
      today: waitsForMorning(had, now),
      sight: how === 'sight',
    }];
  }).sort((a, b) => Number(b.sight) - Number(a.sight) || b.days - a.days);
}

/** "You met it 3 days ago." */
export function metWhen(days: number): string {
  if (days <= 0) return 'You met it earlier today.';
  if (days === 1) return 'You met it yesterday.';
  return days < 14 ? `You met it ${days} days ago.` : `You met it ${Math.round(days / 7)} weeks ago.`;
}
