import type { PuzzleCompletion } from '@/types/models';
import { addDays, isDate } from './corpus';
import { localISODate } from './dates';
import { siteLink } from './share';
import { streakOf } from './streak';

/**
 * A missed day can be won back, but not alone: a friend has to send their
 * result for it. Their link opens that day's puzzle, and solving it from there
 * makes the day count. It gives people who care about a streak a reason to
 * play with someone.
 */
export const RESCUE_DAYS = 3;

/** Smallest run worth bothering a friend about. */
const WORTH_ASKING = 3;

type Done = Pick<PuzzleCompletion, 'puzzleId' | 'days' | 'rescued'>;

/** Whether solving this daily now, from a friend's link, would win its day back. */
export function canRescue(
  id: string,
  completions: Done[],
  today: string = localISODate(),
): boolean {
  return (
    isDate(id) &&
    id < today &&
    id >= addDays(today, -RESCUE_DAYS) &&
    !completions.some((c) => c.puzzleId === id || c.rescued === id || c.days?.includes(id))
  );
}

const withDays = (completions: PuzzleCompletion[], rescued: string[], days: string[] = []) => [
  ...completions,
  ...rescued.map((day) => ({ puzzleId: day, rescued: day, days }) as unknown as PuzzleCompletion),
];

/** The streak once `day` is solved today from a friend's link, if that joins an
 *  earlier run back on. */
export function streakAfter(
  day: string,
  completions: PuzzleCompletion[],
  today: string = localISODate(),
): number | undefined {
  const now = streakOf(withDays(completions, [], []), today).count;
  const then = streakOf(withDays(completions, [day], [today]), today).count;
  return then - now >= WORTH_ASKING ? then : undefined;
}

export interface Rescue {
  /** Days to win back, most recent first. */
  days: string[];
  /** The streak it would restore, those days included. */
  count: number;
}

/** The fewest missed days that would bring a lost streak back, if any would.
 *  Nothing is offered for a day a streak saver already covered. */
export function rescueOffer(
  completions: PuzzleCompletion[],
  today: string = localISODate(),
): Rescue | undefined {
  const missed = Array.from({ length: RESCUE_DAYS }, (_, i) => addDays(today, -1 - i)).filter((d) =>
    canRescue(d, completions, today),
  );
  const now = streakOf(completions, today).count;
  const sets = Array.from({ length: 2 ** missed.length - 1 }, (_, bits) =>
    missed.filter((_, i) => (bits + 1) & (1 << i)),
  ).sort((a, b) => a.length - b.length);
  for (const days of sets) {
    const { count } = streakOf(withDays(completions, days), today);
    if (count - now - days.length >= WORTH_ASKING) return { days, count };
  }
  return undefined;
}

export const weekday = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });

/** The favor to ask, naming the streak at stake. The link works for a friend who has never played, too. */
export function rescueRequest(day: string, count: number, base = siteLink()): string {
  const plea = `I missed ${weekday(day)}'s LEXICON crossword, and my ${count}-day streak is on the line 🔥`;
  return base
    ? `${plea}\n\nCan you rescue me? Solve it here (or just open it, if you already have) and share your result with me: ${base}/puzzle/${day}?ask=1`
    : `${plea}\n\nCan you rescue me? Open that day's puzzle and share your result with me.`;
}
