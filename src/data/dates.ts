/**
 * Puzzle dates are calendar days in the user's own timezone, never UTC.
 *
 * `toISOString().slice(0, 10)` is the tempting one-liner and it is wrong
 * west of UTC: at 8pm in New York it already reports tomorrow. That matters
 * here because the date string is the identity of a puzzle and the key that
 * completions and streaks are recorded under — a mismatch between two
 * screens means one records a solve under tomorrow's date, which then
 * swallows the real solve the next day as a duplicate and stalls the streak.
 */
export function localISODate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "5h 12m" until local midnight, when the next daily arrives. */
export function untilTomorrow(now: Date = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const minutes = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  return h > 0 ? `${h}h ${minutes % 60}m` : `${minutes}m`;
}

/** Seconds as m:ss. */
export function fmtClock(total: number): string {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** A countdown: "12:34" within the hour, "5h 12m" beyond it. */
export function fmtWait(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s < 3600 ? fmtClock(s) : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
