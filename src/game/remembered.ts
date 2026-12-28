import type { CollectedWord, Evidence, PuzzleCompletion, PuzzleWord, Solve } from '@/types/models';
import { isArcane, wordLevel } from '@/data/puzzles';
import { daysBetween } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { wasNews, waitsForMorning } from '@/data/retention';
import { howSolved } from './evidence';

/** A word learned here before, and recalled in this puzzle. */
export interface Remembered {
  word: string;
  /** Calendar days since it was first met. */
  days: number;
  /** Seen earlier today, so mastering it has to wait until tomorrow. */
  today: boolean;
  /** Recalled with at most one letter showing, and not the first. */
  sight: boolean;
  /** How it went the first time. Missing from results kept before this was. */
  first?: Solve;
  /** The day of that, "2026-12-26". */
  met?: string;
  /** Quiz questions answered on it since. */
  practiced?: number;
  /** A quiz had mastered it already, and here it held. */
  held?: boolean;
}

/** Ways of first meeting a word that show it wasn't known. Its crossings filling it in
 *  shows nothing: they were never asked. */
const HARD_WON: Solve[] = ['partly', 'helped', 'struggled', 'revealed'];

/** Hard enough that learning it is worth pointing out. */
const HARD = 3;

const rank = (word: string) => wordLevel(word) + Number(isArcane(word));

/**
 * The words that came back: ones the player hadn't known when they first met
 * them here, and now answered cold. It is the proof that this works, so it has to be
 * true: a word they knew all along is never one. `before` is their collection as it
 * was when this puzzle was opened, and `solves` every puzzle they have solved.
 */
export function rememberedWords(
  words: PuzzleWord[],
  e: Evidence,
  aided: boolean,
  before: Map<string, CollectedWord>,
  puzzleId: string,
  now: number = Date.now(),
  solves: PuzzleCompletion[] = [],
): Remembered[] {
  if (aided) return [];
  // Said once for each word. After that it is only a word they know.
  const said = new Set(solves.flatMap((c) => c.result?.remembered.map((r) => r.word) ?? []));
  return words.flatMap((w) => {
    const had = w.vocab ? before.get(w.vocab) : undefined;
    const how = howSolved(w, e);
    if (!had || said.has(had.word) || had.puzzleId === puzzleId || (how !== 'sight' && how !== 'cold')) return [];
    const met = localISODate(new Date(had.collectedAt));
    const days = daysBetween(met, localISODate(new Date(now)));
    const first = solves.find((c) => c.puzzleId === had.puzzleId)?.result?.how[had.word];
    const practiced = had.reviewCount;
    const known = had.mastery === 'strong' || had.mastery === 'mastered';
    // Whether it took work at first, or was only filled in and then studied here.
    const learned =
      days > 0 && rank(had.word) >= HARD && !!first &&
      (HARD_WON.includes(first) || !!had.missed || (first === 'crossings' && practiced > 0 && known));
    // Without that, only what has just come right can be news.
    if (!learned && (known || !wasNews(had))) return [];
    return [{
      word: had.word,
      days,
      today: waitsForMorning(had, now),
      sight: how === 'sight',
      ...(first ? { first, met, practiced } : {}),
      ...(had.mastery === 'mastered' ? { held: true } : {}),
    }];
  }).sort(
    (a, b) =>
      Number(a.today) - Number(b.today) || rank(b.word) - rank(a.word) || Number(b.sight) - Number(a.sight) || b.days - a.days,
  );
}

/** Words mastered here that weren't known when they were first met: what playing has
 *  taught this player. Only those we saw them not know. */
export function learnedHere(words: CollectedWord[], solves: PuzzleCompletion[]): number {
  const results = new Map(solves.map((c) => [c.puzzleId, c.result]));
  return words.filter((w) => {
    if (w.mastery !== 'mastered') return false;
    const first = results.get(w.puzzleId)?.how[w.word];
    return !!first && (HARD_WON.includes(first) || !!w.missed);
  }).length;
}

/** What to say of the first time. */
export function firstTime(r: Remembered): string {
  switch (r.first) {
    case 'revealed':
      return 'You asked to see it';
    case 'struggled':
      return 'It gave you trouble';
    case 'crossings':
      return 'Its crossings filled it in';
    case 'sight':
    case 'cold':
      return 'You had it, then missed it in a quiz';
    case 'helped':
      return 'Crossings gave you most of it';
    default:
      return 'It took you a few tries';
  }
}

/** "You met it 3 days ago." */
export function metWhen(days: number): string {
  if (days <= 0) return 'You met it earlier today.';
  if (days === 1) return 'You met it yesterday.';
  return days < 14 ? `You met it ${days} days ago.` : `You met it ${Math.round(days / 7)} weeks ago.`;
}
