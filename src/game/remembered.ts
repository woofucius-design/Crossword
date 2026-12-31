import type { CollectedWord, Evidence, PuzzleCompletion, PuzzleWord, Solve } from '@/types/models';
import { isArcane, wordLevel } from '@/data/puzzles';
import { daysBetween } from '@/data/corpus';
import { localISODate } from '@/data/dates';
import { wasNews, waitsForMorning } from '@/data/retention';
import { isFirstMeeting, solveOf } from '@/data/solves';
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
  /** They really hadn't known it, so it is one learned here. Otherwise it only came back. */
  learned?: boolean;
}

/** Ways of first meeting a word that prove it wasn't known. Its crossings filling it in
 *  proves nothing, since they were never asked, nor does needing a few letters: a hard
 *  clue does that to a word known for years. */
const NOT_KNOWN: Solve[] = ['struggled', 'revealed'];
/** Shorter ones are known to anyone who does crosswords: ADO, IRE, LEA. */
const LONG_ENOUGH = 4;

/** Known from its clue the first time, so whatever happened since, not learned here. */
const KNOWN_THEN: Solve[] = ['sight', 'cold'];
/**
 * Whether we saw them really not know a word: they asked to see it, got it wrong in a quiz,
 * or had trouble with it in more than one puzzle, a real struggle in one of them: ACCEDE took
 * a few tries, then beat them, then came. Struggling once is nothing to go by. A tester's
 * list was 21 words they had only needed a moment for, MYTH and REBUILD, to one they hadn't
 * known.
 */
function reallyStruggled(w: CollectedWord, solves: PuzzleCompletion[]): boolean {
  const first = solveOf(w, solves)?.result?.how[w.word];
  if (!first || KNOWN_THEN.includes(first)) return false;
  const went = solves.flatMap((c) => c.result?.how[w.word] ?? []);
  return first === 'revealed' || !!w.missed ||
    (went.includes('struggled') && went.filter((h) => h === 'struggled' || h === 'partly').length > 1);
}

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
    const how = howSolved(w, e, false, had?.mastery);
    if (!had || said.has(had.word) || isFirstMeeting(had, puzzleId, solves) || (how !== 'sight' && how !== 'cold')) return [];
    const met = localISODate(new Date(had.collectedAt));
    const days = daysBetween(met, localISODate(new Date(now)));
    const first = solveOf(had, solves)?.result?.how[had.word];
    const practiced = had.reviewCount;
    const known = had.mastery === 'strong' || had.mastery === 'mastered';
    // A quiz they missed settles it. Otherwise it was a struggle at first, and hasn't come
    // to them from its clue in any puzzle since: then this is no news.
    const again = solves.some((c) => ['sight', 'cold'].includes(c.result?.how[had.word] ?? ''));
    const proof = !!had.missed || (had.word.length >= LONG_ENOUGH && !again && !!first && NOT_KNOWN.includes(first));
    // However well it came today, not one that had only been slow in coming.
    const learned = !had.knew?.yes && days > 0 && reallyStruggled(had, solves);
    // Without a first time to show, only what has just come right can be news.
    const news = !!had.missed || (wasNews(had) && had.mastery === 'learning' && !again && (!first || proof));
    if (!learned && (known || !news)) return [];
    return [{
      word: had.word,
      days,
      today: waitsForMorning(had, now),
      sight: how === 'sight',
      ...(first ? { first, met, practiced } : {}),
      ...(had.mastery === 'mastered' ? { held: true } : {}),
      ...(learned ? { learned: true } : {}),
    }];
  }).sort(
    (a, b) =>
      Number(a.today) - Number(b.today) || rank(b.word) - rank(a.word) || Number(b.sight) - Number(a.sight) || b.days - a.days,
  );
}

/** Trouble the first time with a rare word, and mastered on a later day. With an uncommon one, trouble
 *  once says more about the clue: of 15 words a tester took off this list all were uncommon, RECOIL
 *  and MENACE, and both they put on it were rare. Those take the proof above. */
function troubleAtFirst(w: CollectedWord, solves: PuzzleCompletion[]): boolean {
  const first = solveOf(w, solves)?.result?.how[w.word];
  return !!first && NOT_KNOWN.includes(first) && w.word.length >= LONG_ENOUGH && wordLevel(w.word) >= 4
    && !!w.lastReviewAt && localISODate(new Date(w.lastReviewAt)) > localISODate(new Date(w.collectedAt));
}

/**
 * Words that gave them trouble at first, and that they have mastered since: what playing has
 * taught this player. They are among the mastered ones, and what the player says goes over
 * ours, either way. The results of a puzzle ask for more before they praise one: see rememberedWords.
 */
export const learnedWords = (words: CollectedWord[], solves: PuzzleCompletion[]): CollectedWord[] =>
  words.filter(
    (w) => w.mastery === 'mastered' && !w.knew?.yes &&
      (w.knew?.yes === false || reallyStruggled(w, solves) || troubleAtFirst(w, solves)),
  );
export const learnedHere = (words: CollectedWord[], solves: PuzzleCompletion[]): number => learnedWords(words, solves).length;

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
