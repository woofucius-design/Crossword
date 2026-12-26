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
 * The outcome of one multiple-choice question. Each level has its own test: a
 * definition to pick takes a word to Familiar, a sentence to complete takes it to
 * Strong. Choosing goes no further: mastery takes recalling the word, in
 * applyRecall or a puzzle. A level is only earned once the word has rested.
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
  const top = Math.max(tier, TIERS.indexOf('strong'));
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
 * Naming a word from its meaning. Right is mastered. A miss costs nothing, but
 * the answer has now been shown, so it can't be asked again until tomorrow.
 */
export function applyRecall(w: CollectedWord, right: boolean, now: number = Date.now()): CollectedWord {
  const at = new Date(now).toISOString();
  return right
    ? { ...w, ...STARTS_AT.sight, missed: false, reviewCount: w.reviewCount + 1, lastReviewAt: at }
    : { ...w, seenAt: at };
}

/** Going over a word on a card. It is for learning, so it proves nothing either
 *  way: one the player didn't know is asked sooner. */
export function applyStudy(w: CollectedWord, knew: boolean, now: number = Date.now()): CollectedWord {
  return {
    ...w,
    retention: knew ? w.retention : Math.min(w.retention, DUE_BELOW - 10),
    missed: w.missed || !knew,
    seenAt: new Date(now).toISOString(),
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
  // Mostly from the clue, on another day: a strong word has now been recalled.
  const shown = how === 'cold' && w.mastery === 'strong' ? 'mastered' : STARTS_AT[how].mastery;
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
 * have something to gain: a strong word can only be mastered another day, since
 * naming a word soon after reading its meaning proves nothing, and a mastered
 * one is left alone until it fades. Expects live retention.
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
  return [...words].sort(
    (a, b) =>
      Number(needsWork(b)) - Number(needsWork(a)) ||
      // Real trouble before words that were simply never asked.
      Number(a.mastery === 'new') - Number(b.mastery === 'new') ||
      a.retention - b.retention ||
      Number(a.reviewCount > 0) - Number(b.reviewCount > 0) ||
      TIERS.indexOf(a.mastery) - TIERS.indexOf(b.mastery) ||
      lastSeen(a) - lastSeen(b),
  );
}

/** Within the first six words: four from the front of the queue, two kept for
 *  words that are fading. */
const LEAD = 4;
const FADING_SPOTS = 2;

/**
 * One session of cards. Two spots go to words that have come due after being
 * known. A daily player collects more new words than one session holds, so
 * without them nothing old would ever come back.
 */
function pickSession(words: CollectedWord[], size: number): CollectedWord[] {
  const queue = reviewOrder(words);
  const isFading = (w: CollectedWord) => !needsWork(w) && isDue(w);

  const lead = queue.slice(0, LEAD);
  const others = queue.slice(LEAD);
  const spots = Math.max(0, FADING_SPOTS - lead.filter(isFading).length);
  const fading = others.filter(isFading).slice(0, spots);
  return [...lead, ...fading, ...others.filter((w) => !fading.includes(w))].slice(0, size);
}

/** Cards to study: any word will do, but ones just looked at go to the back. */
export function pickCards(
  words: CollectedWord[],
  size: number,
  now: number = Date.now(),
): CollectedWord[] {
  const rested = (w: CollectedWord) => now >= restedAt(w);
  return [
    ...pickSession(words.filter(rested), size),
    ...pickSession(words.filter((w) => !rested(w)), size),
  ].slice(0, size);
}

/** Questions in one quiz. */
export const QUIZ_LENGTH = 6;

/** Which of the three questions a word is up to: its meaning, a sentence, or
 *  naming it. */
export type Stage = 0 | 1 | 2;
export const stage = (w: Pick<CollectedWord, 'mastery'>): Stage =>
  w.mastery === 'strong' ? 2 : w.mastery === 'new' || w.mastery === 'learning' ? 0 : 1;

/** Recall gets every other question while there are words for it. Players can't
 *  choose the kind, and this is the one they come for: with an even split, someone
 *  who had played a lot at once would sit through forty questions to reach the
 *  last word they could master. */
const TURNS: Stage[] = [2, 0, 2, 1, 2];

/**
 * A quiz, from the words that are ready: always a mix of the three kinds, dealt in
 * turn so that whatever there is most of can't crowd out the rest. When one runs
 * out the others fill in.
 */
export function pickQuiz(ready: CollectedWord[]): CollectedWord[] {
  const order = reviewOrder(ready);
  const piles = [0, 1, 2].map((s) => order.filter((w) => stage(w) === s));
  // The last turn is a word just met, unless a second old one is fading: those are
  // always outnumbered, and nothing else would bring them back.
  const fading = piles[1][1] && isDue(piles[1][1]);
  const dealt = [...TURNS, fading ? 1 : 0].map((s) => piles[s].shift()).filter((w): w is CollectedWord => !!w);
  // Turns nobody could take, shared out from the start of the train.
  while (dealt.length < QUIZ_LENGTH && piles.some((p) => p.length > 0)) {
    for (const p of piles) if (p.length > 0 && dealt.length < QUIZ_LENGTH) dealt.push(p.shift()!);
  }
  return dealt;
}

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

/** What a word has to do next, and when it can. */
export function nextStep(w: CollectedWord, now: number = Date.now()): string {
  if (w.mastery === 'mastered') return "Mastered. If it fades, a quiz will check it's still there.";
  const what = [
    'pick its meaning',
    'complete a sentence with it',
    'recall it from its meaning, and it\'s mastered',
  ][stage(w)];
  const at = readyAt(w, now)!;
  const when = quizReady(w, now)
    ? 'Ready now'
    : at - now <= QUIZ_WAIT * 60_000
    ? `Ready in ${Math.ceil((at - now) / 60_000)} min`
    : 'Ready tomorrow';
  return `Next in a quiz: ${what}. ${when}.`;
}

/** Strong words a quiz could master right now. */
export const toMaster = (words: CollectedWord[], now: number = Date.now()): number =>
  words.filter((w) => w.mastery === 'strong' && quizReady(w, now)).length;

/** Strong words that have to wait, usually until tomorrow. */
export const masterLater = (words: CollectedWord[], now: number = Date.now()): number =>
  words.filter((w) => w.mastery === 'strong' && !quizReady(w, now)).length;
