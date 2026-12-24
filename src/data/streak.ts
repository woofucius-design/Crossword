import type { PuzzleCompletion } from '@/types/models';
import { addDays } from './corpus';
import { localISODate } from './dates';

/**
 * Consecutive days on which something was solved, ending today or yesterday.
 *
 * Always derived from the solve history, never stored: a stored count keeps
 * showing yesterday's flame after a week away. Yesterday still counts because
 * today isn't over yet.
 */
export function currentStreak(
  completions: PuzzleCompletion[],
  today: string = localISODate(),
): number {
  const days = new Set(completions.map((c) => localISODate(new Date(c.completedAt))));
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}
