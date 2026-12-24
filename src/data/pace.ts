/**
 * How quickly a quiz question was answered, as evidence of how well the word
 * is known. Measured against how long the question takes to read, and against
 * the player's own usual pace, so a slow reader isn't taken for a weak one.
 */
export type Speed = 'quick' | 'steady' | 'slow';

/** Taking in a question, deciding and tapping, then skimming the text. That
 *  makes "quick" about 3.5s to pick a word and 5s to pick a definition. */
const SETTLE = 4500;
const PER_CHAR = 30;

const QUICK = 0.5;
const SLOW = 2;
/** Faster than anyone can read: a stray tap or a guess, not knowledge. */
const TOO_FAST = 700;
/** Nobody thinks about one word for this long. They went to do something. */
const TOO_LONG = 90_000;

/** Right answers remembered, and how many it takes to know someone's pace. */
const KEEP = 20;
const ENOUGH = 5;

/** Time taken over time expected, or undefined when the time means nothing. */
export function paceOf(ms: number, charsToRead: number): number | undefined {
  if (ms < TOO_FAST || ms > TOO_LONG) return undefined;
  return ms / (SETTLE + charsToRead * PER_CHAR);
}

export function speedOf(pace: number | undefined, usual: number[]): Speed {
  if (pace === undefined) return 'steady';
  const sorted = [...usual].sort((a, b) => a - b);
  const middle = sorted.length >= ENOUGH ? sorted[Math.floor(sorted.length / 2)] : 1;
  // Only ever in the player's favour. Someone who is always fast shouldn't
  // have to beat their own record to get credit for it.
  const own = Math.max(1, middle);
  return pace <= QUICK * own ? 'quick' : pace >= SLOW * own ? 'slow' : 'steady';
}

export const rememberPace = (usual: number[], pace: number): number[] =>
  [...usual, Math.round(pace * 100) / 100].slice(-KEEP);
