import type { Puzzle } from '@/types/models';
import type { Direction, Letters } from '@/game/logic';

/**
 * A solve, keystroke by keystroke, small enough to keep with a saved game.
 *
 * Each entry starts with the time since the last one in tenths of a second,
 * then what happened:
 *   12a0fR   typed R under an across clue ("d" down), in square 0f
 *   3x0f     erased square 0f
 *   9r0fR    the app revealed square 0f
 *   15?12A   settled on clue 12 across
 *   4!check  asked for a hint
 *   900~     opened it again, having thought this long before leaving
 * Squares count from the top left, in base 36.
 */
export type Trace = string[];

/** Away longer than this is a break, not thinking. */
const LONGEST_PAUSE = 180;
/** Enough for a big puzzle with a lot of second thoughts. */
const LONGEST_TRACE = 4000;

const square = (p: Puzzle, key: string) => {
  const [r, c] = key.split(',').map(Number);
  return (r * p.size.cols + c).toString(36).padStart(2, '0');
};

export class Recorder {
  private last: number;

  constructor(readonly trace: Trace = [], now = Date.now()) {
    this.last = now;
  }

  private add(what: string, now: number) {
    const tenths = Math.round(Math.min(Math.max(now - this.last, 0), LONGEST_PAUSE * 1000) / 100);
    this.last = now;
    if (this.trace.length < LONGEST_TRACE) this.trace.push(tenths + what);
  }

  /** Notes whatever changed between two states of the board. */
  letters(
    p: Puzzle,
    before: Letters,
    after: Letters,
    via: Record<string, Direction>,
    now = Date.now(),
  ) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[key] === after[key]) continue;
      const at = square(p, key);
      if (!after[key]) this.add(`x${at}`, now);
      else this.add(`${via[key] ? via[key][0] : 'r'}${at}${after[key]}`, now);
    }
  }

  look(clueId: string, now = Date.now()) {
    this.add(`?${clueId}`, now);
  }

  hint(kind: string, now = Date.now()) {
    this.add(`!${kind}`, now);
  }

  /**
   * Opened again. The clock kept the time between the last entry and leaving, and nothing
   * here did: this makes up the difference, however long, so that the two agree.
   */
  reopened(seconds: number) {
    const noted = this.trace.reduce((sum, e) => sum + parseInt(e, 10), 0);
    if (this.trace.length < LONGEST_TRACE) this.trace.push(`${Math.max(0, Math.round(seconds * 10) - noted)}~`);
  }

  /** Letters typed, not counting reveals. */
  get typed(): number {
    return this.trace.filter((e) => /^\d+[ad]/.test(e)).length;
  }
}
