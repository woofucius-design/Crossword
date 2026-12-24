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

/** How long a shared link keeps working after its day. */
const LINK_DAYS = 7;

/**
 * Which puzzle a link should open. Starters always do, and so does any daily
 * the player owns. Beyond that a link is an invitation to a recent puzzle, or
 * to tomorrow's when a friend's time zone is ahead, not a way into the archive.
 */
export function openableId(
  id: string,
  bank: string[],
  today: string = dailyId(),
): { id: string; expired: boolean } {
  if (starterIds().includes(id) || bank.includes(id)) return { id, expired: false };
  const { anchor } = load();
  if (!isDate(id) || id < anchor) return { id: today, expired: false };
  const recent = id >= addDays(today, -LINK_DAYS) && id <= addDays(today, 1);
  return recent ? { id, expired: false } : { id: today, expired: id < today };
}

/**
 * Ids come from the URL as well as from the app, so anything malformed, out
 * of range or more than a day ahead resolves to today's puzzle.
 */
export function getPuzzle(id: string): Puzzle {
  const c = load();
  const starter = starterIds().indexOf(id);
  const today = dailyId();
  // A friend whose clock is ahead can share tomorrow's.
  const lastOpen = dailyId(addDays(today, 1));
  const known = starter >= 0 || (isDate(id) && id >= c.anchor && id <= lastOpen);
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
