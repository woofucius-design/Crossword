/** US rules on children's data apply under 13. */
export const MIN_AGE = 13;

/**
 * Whether someone born in this month is certainly old enough. In the month
 * they turn 13 the day matters and we don't ask for it, so that month waits.
 */
export function oldEnough(month: number, year: number, now: Date = new Date()): boolean {
  const months = (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month);
  return months > MIN_AGE * 12;
}

/** Only whether someone was too young is kept, never a birthday. */
const KEY = 'lexicon.age.v1';
/** They'll be older one day, so ask again after a while. */
const ASK_AGAIN = 180 * 86_400_000;

export type Age = 'unknown' | 'ok' | 'young';

/**
 * "Old enough" lasts for this tab only: long enough to come back from Google,
 * not long enough for a younger sibling to inherit. "Too young" is remembered,
 * so the question can't simply be answered again.
 */
export function recallAge(now: number = Date.now()): Age {
  try {
    const since = Number(window.localStorage.getItem(KEY));
    if (since && now - since < ASK_AGAIN) return 'young';
    return window.sessionStorage.getItem(KEY) === 'ok' ? 'ok' : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function rememberAge(age: Age): void {
  try {
    if (age === 'young') window.localStorage.setItem(KEY, String(Date.now()));
    if (age === 'ok') window.sessionStorage.setItem(KEY, 'ok');
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // a browser without storage just gets asked each time
  }
}

/** Whether how they solve may be sent: they said yes, and nobody has since said this player is
 *  under 13. */
export const mayShare = (yes: boolean | null): boolean => yes === true && recallAge() !== 'young';

/** A birth year someone could plausibly have, or undefined. */
export function parseYear(text: string, now: Date = new Date()): number | undefined {
  const y = /^\d{4}$/.test(text) ? Number(text) : NaN;
  return y >= now.getFullYear() - 110 && y <= now.getFullYear() ? y : undefined;
}
