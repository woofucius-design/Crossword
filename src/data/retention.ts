import type { CollectedWord, MasteryTier, Solve } from '@/types/models';
import { localISODate } from './dates';
import { wordLevel } from './puzzles';
import type { Speed } from './pace';

const DAY = 86_400_000;

/**
 * Days for recall to halve. Each successful, spaced review moves a word up a
 * tier and so roughly doubles how long it can be left alone. A word is due
 * at 70%, about half a half-life in: under a day for a new word, a month
 * for a mastered one.
 */
const HALF_LIFE: Record<MasteryTier, number> = {
  new: 1.7,
  learning: 4,
  familiar: 10,
  strong: 24,
  mastered: 60,
};

export const DUE_BELOW = 70;

/** Whole days since a timestamp. */
export function daysSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / DAY));
}

/**
 * Estimated recall right now. The stored `retention` is the value at the last
 * review; time does the rest.
 */
export function retentionNow(w: CollectedWord, now: number = Date.now()): number {
  const days = Math.max(0, (now - Date.parse(w.lastReviewAt ?? w.collectedAt)) / DAY);
  return Math.round(w.retention * 0.5 ** (days / HALF_LIFE[w.mastery]));
}

/** `new` is off the scale, not at the bottom of it: its crossings filled the
 *  word in, so the player was never asked. Everything after it was shown. */
export const TIERS: MasteryTier[] = ['new', 'learning', 'familiar', 'strong', 'mastered'];

export const TIER_NAME: Record<MasteryTier, string> = {
  new: 'Untested',
  learning: 'Learning',
  familiar: 'Familiar',
  strong: 'Strong',
  mastered: 'Mastered',
};

/** Minutes a word rests after a puzzle or a quiz. Asked sooner, the player
 *  would only be repeating what is still in front of their eyes. */
export const QUIZ_WAIT = 30;

const restedAt = (w: CollectedWord) => lastSeen(w) + QUIZ_WAIT * 60_000;

/**
 * The outcome of one review. A level is only earned once the word has rested,
 * and mastery not before the day after it was last seen. Otherwise tapping
 * "Got it" five times in a minute would call a word mastered.
 *
 * A quick right answer can skip a tier, though never straight to mastered. A
 * slow one keeps the tier: they got there, but the word isn't ready for a
 * longer gap. Being slow never costs anything already earned.
 */
export function applyReview(
  w: CollectedWord,
  gotIt: boolean,
  now: number = Date.now(),
  speed: Speed = 'steady',
): CollectedWord {
  const tier = TIERS.indexOf(w.mastery);
  const rested = now >= restedAt(w);
  const top = Math.max(tier, TIERS.indexOf(seenOn(w, now) ? 'strong' : 'mastered'));
  // Off the scale so far, an untested word joins it as if from its first step.
  const from = Math.max(tier, 1);
  const up = Math.min(from + 1, TIERS.length - 1);
  const earned =
    speed === 'quick'
      ? Math.max(up, Math.min(from + 2, TIERS.indexOf('strong')))
      : speed === 'slow'
      ? Math.max(tier, 1)
      : up;
  const next = gotIt
    ? rested ? Math.min(earned, top) : tier
    : Math.max(tier - 1, 1);
  return {
    ...w,
    mastery: TIERS[next],
    // A miss stays below the due line so the word comes straight back.
    retention: gotIt ? 100 : DUE_BELOW - 10,
    reviewCount: w.reviewCount + 1,
    missed: w.missed || !gotIt,
    lastReviewAt: new Date(now).toISOString(),
  };
}

/**
 * Where a word starts, from how it was solved. Only recalling it with next to
 * nothing showing starts at the top: that is as hard as a mastery round. A word filled in by its crossings is new, since nobody was asked it.
 */
export const STARTS_AT: Record<Solve, Pick<CollectedWord, 'mastery' | 'retention'>> = {
  sight: { mastery: 'mastered', retention: 100 },
  cold: { mastery: 'strong', retention: 100 },
  partly: { mastery: 'familiar', retention: 100 },
  struggled: { mastery: 'learning', retention: 100 },
  crossings: { mastery: 'new', retention: 100 },
  revealed: { mastery: 'learning', retention: DUE_BELOW - 10 },
};

/**
 * A word the player already had, met again in another puzzle. Answering it
 * counts as a review and asking for it as a miss. Anything in between says
 * too little to move it, except that an untested word has now been tested.
 *
 * Recalling a word learned earlier the same day is worth celebrating, but it
 * isn't mastery yet: see waitsForTomorrow.
 */
export function applySolve(
  w: CollectedWord,
  how: Solve,
  now: number = Date.now(),
): CollectedWord {
  if (how === 'revealed') return applyReview(w, false, now);
  if (how === 'struggled' && w.mastery === 'new') return { ...w, mastery: 'learning' };
  if (how === 'struggled' || how === 'crossings') return w;
  const next = applyReview(w, true, now);
  const shown = STARTS_AT[how].mastery;
  const level = Math.max(TIERS.indexOf(shown), TIERS.indexOf(next.mastery));
  const most = waitsForTomorrow(w, now) ? TIERS.indexOf('strong') : level;
  return { ...next, mastery: TIERS[Math.min(level, most)] };
}

/** Below the comfortable threshold. Expects live retention, as the store serves it. */
export function isDue(w: CollectedWord): boolean {
  return w.retention < DUE_BELOW;
}

/**
 * Whether a quiz should ask this word now. Besides having rested, it has to
 * have something to gain: a strong word can only be mastered another day, and a
 * mastered one is left alone until it fades. Expects live retention.
 */
export function quizReady(w: CollectedWord, now: number = Date.now()): boolean {
  if (now < restedAt(w)) return false;
  if (w.mastery === 'mastered') return isDue(w);
  return w.mastery !== 'strong' || !seenOn(w, now);
}

/** When it will be, if only time is needed. */
function readyAt(w: CollectedWord, now: number): number | undefined {
  if (w.mastery === 'mastered') return undefined;
  if (w.mastery !== 'strong' || !seenOn(w, now)) return restedAt(w);
  const d = new Date(now);
  return Math.max(restedAt(w), new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime());
}

/** When a quiz will next have something to ask, and how many words will be ready
 *  within half an hour of that. */
export function quizNext(
  words: CollectedWord[],
  now: number = Date.now(),
): { at: number; words: number } | undefined {
  const times = words.map((w) => readyAt(w, now)).filter((t): t is number => t !== undefined && t > now);
  if (times.length === 0) return undefined;
  const at = Math.min(...times);
  return { at, words: times.filter((t) => t <= at + QUIZ_WAIT * 60_000).length };
}

/** "12 words", "1 word". */
export const nWords = (n: number): string => `${n} ${n === 1 ? 'word' : 'words'}`;

/** Not reviewed yet, and the solve didn't show the player knew it. */
const needsWork = (w: CollectedWord) =>
  w.reviewCount === 0 && (w.mastery === 'new' || w.mastery === 'learning');

/**
 * What to review next: words the player struggled with and hasn't reviewed,
 * then the most faded, then ones never reviewed, then those seen longest ago.
 * The last steps matter: everything answered right today sits at 100%, and
 * without them a tie deals the same words every time.
 */
export function reviewOrder(words: CollectedWord[]): CollectedWord[] {
  const seen = (w: CollectedWord) => Date.parse(w.lastReviewAt ?? w.collectedAt);
  return [...words].sort(
    (a, b) =>
      Number(needsWork(b)) - Number(needsWork(a)) ||
      // Real trouble before words that were simply never asked.
      Number(a.mastery === 'new') - Number(b.mastery === 'new') ||
      a.retention - b.retention ||
      Number(a.reviewCount > 0) - Number(b.reviewCount > 0) ||
      TIERS.indexOf(a.mastery) - TIERS.indexOf(b.mastery) ||
      seen(a) - seen(b),
  );
}

/** Within the first six words, which is one quiz: four from the front of the
 *  queue, two kept for words that are fading. */
const LEAD = 4;
const FADING_SPOTS = 2;

/**
 * One session. `asked` are words the player came here for, from a solved
 * puzzle or a tap on a word. They lead until they've been reviewed on this
 * visit, then make way, so another round is never the same round.
 *
 * Two spots go to words that have come due after being known. A daily player collects
 * more new words than one quiz holds, so without them nothing old would ever
 * come back.
 */
export function pickSession(
  words: CollectedWord[],
  size: number,
  asked: string[] = [],
  since: number = 0,
): CollectedWord[] {
  const order = reviewOrder(words);
  const wanted = (w: CollectedWord) =>
    asked.includes(w.word) && (!w.lastReviewAt || Date.parse(w.lastReviewAt) < since);
  const queue = [...order.filter(wanted), ...order.filter((w) => !wanted(w))];
  const isFading = (w: CollectedWord) => !needsWork(w) && isDue(w);

  const lead = queue.slice(0, LEAD);
  const others = queue.slice(LEAD);
  const spots = Math.max(0, FADING_SPOTS - lead.filter(isFading).length);
  const fading = others.filter(isFading).slice(0, spots);
  return [...lead, ...fading, ...others.filter((w) => !fading.includes(w))].slice(0, size);
}

const ROUND = 10;

const wellKnown = (w: CollectedWord) => w.mastery === 'strong' || w.mastery === 'familiar';

/** When the word and its meaning were last in front of the player. */
export const lastSeen = (w: CollectedWord) =>
  Math.max(...[w.collectedAt, w.lastReviewAt, w.seenAt].map((t) => (t ? Date.parse(t) : 0)));

/** Whether that was on the same calendar day as `now`. */
export const seenOn = (w: CollectedWord, now: number) =>
  localISODate(new Date(lastSeen(w))) === localISODate(new Date(now));

/**
 * Whether the word was news to this player. Its crossings filling it in proves
 * nothing: they were never asked. So unless they have shown they didn't know
 * it, only words that few people know get the benefit of the doubt.
 */
export const wasNews = (w: CollectedWord): boolean =>
  !!w.missed || ((w.mastery === 'new' || w.mastery === 'learning') && wordLevel(w.word) >= 4);

/**
 * Whether recalling this word now would come too soon to call it mastered. A
 * word learned today may be gone tomorrow. But one that was only ever filled in
 * by its crossings wasn't learned today, so knowing it counts in full.
 */
export const waitsForTomorrow = (w: CollectedWord, now: number = Date.now()): boolean =>
  w.mastery !== 'mastered' && seenOn(w, now) && (w.mastery !== 'new' || wasNews(w));

/**
 * Ready for a mastery round: known fairly well, and not seen since yesterday.
 * Naming a word minutes after reading its definition shows nothing. Doing it
 * the next day does. A word missed today has been seen, so it waits as well.
 */
export const canProve = (w: CollectedWord, misses: Record<string, string>, today: string) =>
  wellKnown(w) && misses[w.word] !== today && localISODate(new Date(lastSeen(w))) < today;

/** How many more will be ready tomorrow. */
export const readyTomorrow = (
  words: CollectedWord[],
  misses: Record<string, string>,
  today: string,
): number => words.filter((w) => wellKnown(w) && !canProve(w, misses, today)).length;

/** A mastery round: words asked for by name, then the best known. */
export function pickMastery(
  words: CollectedWord[],
  misses: Record<string, string>,
  today: string,
  asked: string[] = [],
): CollectedWord[] {
  return words
    .filter((w) => canProve(w, misses, today))
    .sort(
      (a, b) =>
        Number(asked.includes(b.word)) - Number(asked.includes(a.word)) ||
        TIERS.indexOf(b.mastery) - TIERS.indexOf(a.mastery),
    )
    .slice(0, ROUND);
}
