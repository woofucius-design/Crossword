import { localISODate } from './dates';

/** Days of reminders to book ahead. Opening the app books a new run, so they
 *  stop by themselves two weeks after someone stops playing. */
const DAYS_AHEAD = 14;

export interface Reminder {
  at: Date;
  title: string;
  body: string;
}

/**
 * The reminders to have booked right now. Skips today once it's solved, since
 * being nagged about something already done is how reminders get turned off.
 */
export function planReminders(
  hour: number,
  streak: { count: number; solvedToday: boolean },
  now: Date = new Date(),
  /** The Monday a weekly recap will be waiting, if one will. */
  recapDay?: string,
): Reminder[] {
  const plan: Reminder[] = [];
  for (let i = 0; i <= DAYS_AHEAD; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour);
    if (at <= now || (i === 0 && streak.solvedToday)) continue;
    // Only the next one can truthfully mention the streak.
    const next = plan.length === 0 && i <= 1;
    if (localISODate(at) === recapDay) {
      plan.push({
        at,
        title: 'Your weekly recap is ready',
        body: "See the words you collected, then play today's puzzle.",
      });
      continue;
    }
    plan.push({
      at,
      title: "Today's puzzle is ready",
      body:
        next && streak.count >= 2
          ? `Keep your ${streak.count}-day streak going.`
          : 'A few minutes, a few new words.',
    });
  }
  return plan;
}

/** "4 PM" */
export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

/** When to offer: the hour they are playing now, kept out of the night. */
export const suggestedHour = (now: Date = new Date()) =>
  Math.min(21, Math.max(7, now.getHours()));
