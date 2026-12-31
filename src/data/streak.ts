import type { PuzzleCompletion } from '@/types/models';
import { addDays } from './corpus';
import { localISODate } from './dates';

/** Solved days it takes to earn another streak saver. */
export const SAVER_EVERY = 7;
export const MAX_SAVERS = 2;

export interface Streak {
  /** Days solved in the current run. Saved days keep it alive, not longer. */
  count: number;
  /** Missed days that can still be covered. */
  savers: number;
  /** Missed days in this run that a saver covered. */
  saved: string[];
  solvedToday: boolean;
  /** Today's solve earned a saver. */
  earnedToday: boolean;
  /** Longest run ever. */
  best: number;
}

const daysRescued = (completions: PuzzleCompletion[]) =>
  completions.flatMap((c) => c.rescued ?? []);

/** A day won back with a friend's help was solved in the end, so it counts. */
const daysSolved = (completions: PuzzleCompletion[]) =>
  new Set([...completions.flatMap((c) => c.days ?? []), ...daysRescued(completions)]);

/**
 * The streak, replayed from solve history and never stored: a stored count
 * keeps showing yesterday's flame after a week away, and a stored saver could
 * be spent twice.
 *
 * Each run starts with one saver, spent automatically on the first missed
 * day. A single bad day shouldn't cost weeks of effort, and the person who
 * just missed one is the last person to ask for a decision about it.
 */
export function streakOf(
  completions: PuzzleCompletion[],
  today: string = localISODate(),
): Streak {
  const solved = daysSolved(completions);
  const s: Streak = {
    count: 0, savers: 1, saved: [], solvedToday: solved.has(today), earnedToday: false, best: 0,
  };
  const first = [...solved].sort()[0];
  if (!first) return s;

  for (let day = first; day <= today; day = addDays(day, 1)) {
    if (solved.has(day)) {
      s.count += 1;
      s.best = Math.max(s.best, s.count);
      if (s.count % SAVER_EVERY === 0 && s.savers < MAX_SAVERS) {
        s.savers += 1;
        s.earnedToday = day === today;
      }
    } else if (day === today) {
      break; // today isn't over yet
    } else if (s.count > 0 && s.savers > 0) {
      s.savers -= 1;
      s.saved.push(day);
    } else {
      s.count = 0;
      s.savers = 1;
      s.saved = [];
    }
  }
  return s;
}

/** Dailies finished on their own day, which a solve that runs past midnight still is. */
export const dailiesOnTheDay = (completions: PuzzleCompletion[]): number =>
  new Set(completions.flatMap((c) => {
    const id = c.puzzleId.split('@')[0];
    return /^\d{4}-\d\d-\d\d$/.test(id) && c.days?.includes(id) ? [id] : [];
  })).size;

export type DayState = 'solved' | 'rescued' | 'saved' | 'missed' | 'open';

/** The last seven days, oldest first, for the week strip. */
export function lastWeek(
  completions: PuzzleCompletion[],
  streak: Streak,
  today: string = localISODate(),
): { day: string; state: DayState }[] {
  const solved = daysSolved(completions);
  const rescued = daysRescued(completions);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    const state: DayState = rescued.includes(day)
      ? 'rescued'
      : solved.has(day)
      ? 'solved'
      : streak.saved.includes(day)
      ? 'saved'
      : day === today
      ? 'open'
      : 'missed';
    return { day, state };
  });
}

/** Months from this one back to the first solve, as "2026-12". */
export function monthsPlayed(completions: PuzzleCompletion[], today: string = localISODate()): string[] {
  const first = [...daysSolved(completions), today].sort()[0].slice(0, 7);
  const out = [today.slice(0, 7)];
  while (out.at(-1)! > first) out.push(addDays(`${out.at(-1)}-01`, -1).slice(0, 7));
  return out;
}

/** 'ahead' is still to come, and 'before' is from before they ever played. */
export type MonthDay = { day: string; state: DayState | 'ahead' | 'before' };

/** A month's days, with blanks in front so that weeks start on Monday. */
export function monthOf(
  month: string,
  completions: PuzzleCompletion[],
  streak: Streak,
  today: string = localISODate(),
): (MonthDay | null)[] {
  const solved = daysSolved(completions);
  const rescued = daysRescued(completions);
  const first = [...solved].sort()[0] ?? today;
  const start = `${month}-01`;
  const out: (MonthDay | null)[] = Array.from({ length: (new Date(`${start}T00:00:00Z`).getUTCDay() + 6) % 7 }, () => null);
  for (let day = start; day.startsWith(month); day = addDays(day, 1)) {
    out.push({
      day,
      state: rescued.includes(day) ? 'rescued'
        : solved.has(day) ? 'solved'
        : streak.saved.includes(day) ? 'saved'
        : day === today ? 'open'
        : day > today ? 'ahead'
        : day < first ? 'before'
        : 'missed',
    });
  }
  return out;
}
