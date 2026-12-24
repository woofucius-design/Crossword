import type { Puzzle } from '@/types/models';
import {
  addDays,
  daysBetween,
  isDate,
  starterId,
  unpackDaily,
  unpackStarter,
  type PackedCorpus,
} from './corpus';
import { localISODate } from './dates';

/**
 * The whole corpus ships inside the binary: no backend, no per-request cost,
 * and every puzzle works offline. `require`d on first use so the parse never
 * delays startup, and each puzzle is unpacked only when something asks for it.
 */
let corpus: PackedCorpus | null = null;
const unpacked = new Map<string, Puzzle>();

function load(): PackedCorpus {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  if (!corpus) corpus = require('./corpus.json') as PackedCorpus;
  return corpus;
}

/**
 * Id of the puzzle of the day, the same for every player. The corpus is
 * finite: once the calendar runs past the last puzzle this holds at the
 * newest one rather than showing an empty screen.
 */
export function dailyId(today: string = localISODate()): string {
  const { anchor, puzzles } = load();
  const last = addDays(anchor, puzzles.length - 1);
  if (today < anchor) return anchor;
  return today > last ? last : today;
}

export function starterIds(): string[] {
  return load().starters.map((_, i) => starterId(i));
}

/**
 * Ids come from the URL as well as from the app, so anything malformed, out
 * of range or still in the future resolves to today's puzzle.
 */
export function getPuzzle(id: string): Puzzle {
  const c = load();
  const starter = starterIds().indexOf(id);
  const today = dailyId();
  const known = starter >= 0 || (isDate(id) && id >= c.anchor && id <= today);
  const key = known ? id : today;
  let puzzle = unpacked.get(key);
  if (!puzzle) {
    puzzle =
      starter >= 0 ? unpackStarter(c, starter) : unpackDaily(c, daysBetween(c.anchor, key));
    unpacked.set(key, puzzle);
  }
  return puzzle;
}

const SIZE_NAMES: Record<number, string> = { 7: 'Mini', 9: 'Quick', 11: 'Classic', 15: 'Big' };

/** "Mini 7×7". */
export function sizeLabel(p: Puzzle): string {
  const n = p.size.cols;
  return `${SIZE_NAMES[n] ?? ''} ${n}×${n}`.trim();
}

export function satCount(p: Puzzle): number {
  return p.words.filter((w) => w.isSATVocab).length;
}

/** The starter to offer next: the first one not solved yet. */
export function nextStarter(solved: Set<string>): string | undefined {
  return starterIds().find((id) => !solved.has(id));
}
