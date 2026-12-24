import type { Puzzle } from '@/types/models';
import { daysBetween, addDays, unpackPuzzle, type PackedCorpus } from './corpus';
import { localISODate } from './dates';

/**
 * The whole corpus ships inside the binary: no backend, no per-request cost,
 * and every puzzle works offline. `require`d on first use so the parse never
 * delays startup, and each puzzle is unpacked only when something asks for it.
 */
let corpus: PackedCorpus | null = null;
const unpacked = new Map<number, Puzzle>();

function load(): PackedCorpus {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  if (!corpus) corpus = require('./corpus.json') as PackedCorpus;
  return corpus;
}

/** First and last dates the corpus covers. Every day between has a puzzle. */
export function puzzleDateRange(): { first: string; last: string } {
  const { anchor, puzzles } = load();
  return { first: anchor, last: addDays(anchor, puzzles.length - 1) };
}

/**
 * The date whose puzzle counts as "today's". Normally just today, but the
 * corpus is finite: once the calendar runs past the last published puzzle
 * this holds at the newest one rather than showing an empty screen.
 */
export function currentPuzzleDate(today: string = localISODate()): string {
  const { first, last } = puzzleDateRange();
  if (today < first) return first;
  if (today > last) return last;
  return today;
}

/**
 * Puzzle for a date. Dates come from the URL as well as from the app, so
 * anything malformed, out of range or still in the future resolves to today.
 */
export function getPuzzle(date: string): Puzzle {
  const c = load();
  const today = currentPuzzleDate();
  const wanted =
    /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= c.anchor && date <= today ? date : today;
  const i = daysBetween(c.anchor, wanted);
  let puzzle = unpacked.get(i);
  if (!puzzle) {
    puzzle = unpackPuzzle(c, i);
    unpacked.set(i, puzzle);
  }
  return puzzle;
}

/** Sundays are the big grid, the way newspapers pace a week. */
export function puzzleTitle(p: Puzzle): string {
  return p.size.cols > 11 ? 'Sunday Challenge' : 'Daily Puzzle';
}

export function satCount(p: Puzzle): number {
  return p.words.filter((w) => w.isSATVocab).length;
}
