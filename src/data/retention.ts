import type { CollectedWord, MasteryTier, Solve } from '@/types/models';
import { localISODate } from './dates';
import { relativesOf, wordLevel } from './puzzles';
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

/** A mastered word is checked after about a month, then two, then every four. */
const MOST_DOUBLINGS = 2;
/** Below this, enough of the wait has passed for knowing it still to count. */
const LONG_ENOUGH = 85;

const halfLife = (w: CollectedWord): number =>
  HALF_LIFE[w.mastery] * (w.mastery === 'mastered' ? 2 ** Math.min(w.kept ?? 0, MOST_DOUBLINGS) : 1);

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
  return Math.round(w.retention * 0.5 ** (days / halfLife(w)));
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
    doubt: gotIt ? null : 'missed',
    kept: !gotIt ? 0 : w.mastery === 'mastered' && retentionNow(w, now) < LONG_ENOUGH ? (w.kept ?? 0) + 1 : w.kept,
    lastReviewAt: new Date(now).toISOString(),
  };
}

/**
 * Naming a word from its meaning. Right is mastered. A miss costs nothing, but
 * the answer has now been shown, so it can't be asked again until tomorrow. It is
 * one to study in the meantime.
 */
export function applyRecall(w: CollectedWord, right: boolean, now: number = Date.now()): CollectedWord {
  const at = new Date(now).toISOString();
  return right
    ? { ...w, ...STARTS_AT.sight, missed: false, doubt: null, reviewCount: w.reviewCount + 1, lastReviewAt: at }
    : { ...w, retention: Math.min(w.retention, DUE_BELOW - 10), missed: true, doubt: 'missed', seenAt: at };
}

/** Going over a word on a card. It is for learning, so it proves nothing and moves
 *  no level. But a player who says they know a word now may be right, so it is no
 *  longer one to study: a quiz finds out, soon, and a miss brings it back. */
export function applyStudy(w: CollectedWord, knew: boolean, now: number = Date.now()): CollectedWord {
  return {
    ...w,
    retention: knew ? w.retention : Math.min(w.retention, DUE_BELOW - 10),
    missed: w.missed || !knew,
    doubt: knew ? null : 'missed',
    carded: true,
    seenAt: new Date(now).toISOString(),
  };
}

/**
 * Where a word starts, from how it was solved. One the player plainly knew starts
 * at the top: there is nothing to teach, and a check comes later anyway. A word filled in by its crossings is new, since nobody was asked it.
 */
export const STARTS_AT: Record<Solve, Pick<CollectedWord, 'mastery' | 'retention'>> = {
  sight: { mastery: 'mastered', retention: 100 },
  cold: { mastery: 'strong', retention: 100 },
  partly: { mastery: 'familiar', retention: 100 },
  helped: { mastery: 'learning', retention: 100 },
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
 * isn't mastery yet: see waitsForMorning.
 */
/** The same for a particular word: one they didn't get by themselves is still
 *  likely to be known unless it is rare, so it has less to go through. */
export const startsAt = (word: string, how: Solve) =>
  STARTS_AT[(how === 'struggled' || how === 'helped') && !maybeUnknown(word) ? 'partly' : how];

/** A mastered word that this one is so close to that they likely know it too. */
export const knownRelative = (word: string, collected: CollectedWord[]): string | undefined =>
  relativesOf(word).find((r) => collected.some((w) => w.word === r && w.mastery === 'mastered'));

/** The relative that gives a word just met a head start, if it needs one: not when
 *  the player mastered it anyway, nor when they asked for the answer. */
export const headStart = (word: string, how: Solve, collected: CollectedWord[]): string | undefined =>
  how === 'sight' || how === 'revealed' ? undefined : knownRelative(word, collected);

export function applySolve(
  w: CollectedWord,
  how: Solve,
  now: number = Date.now(),
): CollectedWord {
  if (how === 'revealed') return applyReview(w, false, now);
  if (how === 'crossings') return w;
  const mastery = w.mastery === 'new' ? startsAt(w.word, how).mastery : w.mastery;
  if (how === 'helped') return { ...w, mastery };
  if (how === 'struggled') {
    return { ...w, mastery, doubt: studyReason(w) === 'missed' ? 'missed' : 'struggled' };
  }
  const next = applyReview(w, true, now);
  // Mostly from the clue, on another day: a strong word has now been recalled.
  const shown = how === 'cold' && w.mastery === 'strong' ? 'mastered' : STARTS_AT[how].mastery;
  const level = Math.max(TIERS.indexOf(shown), TIERS.indexOf(next.mastery));
  const most = waitsForMorning(w, now) ? TIERS.indexOf('strong') : level;
  return { ...next, mastery: TIERS[Math.min(level, most)] };
}

/** Below the comfortable threshold. Expects live retention, as the store serves it. */
export function isDue(w: CollectedWord): boolean {
  return w.retention < DUE_BELOW;
}

/**
 * Whether a quiz should ask this word now. Besides having rested, it has to
 * have something to gain: a strong word can only be mastered after a night, since
 * naming a word soon after reading its meaning proves nothing, and a mastered
 * one is left alone until it fades. Expects live retention.
 */
export function quizReady(w: CollectedWord, now: number = Date.now()): boolean {
  if (now < restedAt(w)) return false;
  if (w.mastery === 'mastered') return isDue(w);
  return w.mastery !== 'strong' || now >= sleptAt(w);
}

/** When it will be, if only time is needed. */
function readyAt(w: CollectedWord): number | undefined {
  if (w.mastery === 'mastered') return undefined;
  return w.mastery === 'strong' ? sleptAt(w) : restedAt(w);
}

/** When a quiz will next have something to ask, and how many words will be ready
 *  within half an hour of that. */
export function quizNext(
  words: CollectedWord[],
  now: number = Date.now(),
): { at: number; words: number } | undefined {
  const times = words.map((w) => readyAt(w)).filter((t): t is number => t !== undefined && t > now);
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

/**
 * Below this, rare, trouble with a word was most likely the clue's doing. A tester
 * who went through the 54 words they had struggled with knew 23 of the 32 common and
 * uncommon ones well and wanted no help with them, but only 4 of the 22 rare ones.
 * Nothing about how they had solved them told the two apart nearly as well.
 */
const HARD_ENOUGH = 4;

/** Whether struggling with this word suggests it isn't one the player knows. */
export const maybeUnknown = (word: string): boolean => wordLevel(word) >= HARD_ENOUGH;

/**
 * Why a word is worth studying, if it is: the player missed it, or struggled with
 * it in a puzzle. Only what they did counts. A word that is merely new, or not
 * seen for a while, is one the app isn't sure about: a quiz is for that.
 */
export function studyReason(w: CollectedWord): 'missed' | 'struggled' | undefined {
  const doubt =
    w.doubt !== undefined
      ? w.doubt
      : w.missed && isDue(w)
      ? 'missed'
      : w.mastery === 'learning' && w.reviewCount === 0
      ? 'struggled'
      : null;
  if (doubt === 'struggled' && !maybeUnknown(w.word)) return undefined;
  return doubt ?? undefined;
}

/** A word to study that is ready to be recalled. Its card would give the answer
 *  away and cost the player a day, so the quiz gets it first. */
export const recallFirst = (w: CollectedWord, now: number = Date.now()): boolean =>
  !!studyReason(w) && stage(w) === 2 && quizReady(w, now);

export const toStudy = (w: CollectedWord, now: number = Date.now()): boolean =>
  !!studyReason(w) && !recallFirst(w, now);

/** Whether the player may see the word's quiz sentence complete. Completing it is
 *  what makes a word strong, and checks a mastered one that has faded. */
export const sentenceKnown = (w: CollectedWord): boolean =>
  w.mastery === 'strong' || (w.mastery === 'mastered' && !isDue(w));

/** How sure the app is of a word at each level, whatever its age. */
const SURE: Record<MasteryTier, number> = { new: 0.5, learning: 0.6, familiar: 0.75, strong: 0.9, mastered: 1 };

/**
 * How sure the app is that a word is still known, for its own use: about 0 to 125.
 * Time wears it down, and few people know a rare word to begin with. One seen in
 * the last day can wait its turn.
 */
const sureness = (w: CollectedWord, now: number): number =>
  w.retention * SURE[w.mastery] - 5 * (wordLevel(w.word) - 2) + (now - lastSeen(w) < DAY ? 25 : 0);

/**
 * Whether going over a word now would do no harm. One to study has its own deck,
 * and a test due comes before its card. For a strong word that is recall, which
 * its card mustn't put off to another day either. For the levels before it a card
 * costs only the half hour that any word rests.
 */
export function canRefresh(w: CollectedWord, now: number = Date.now()): boolean {
  if (studyReason(w) || now < restedAt(w)) return false;
  if (w.mastery === 'mastered') return !quizReady(w, now);
  if (w.mastery !== 'strong') return true;
  const day = (t: number) => localISODate(new Date(t));
  return !quizReady(w, now) && day(sleptAt({ ...w, seenAt: new Date(now).toISOString() })) === day(sleptAt(w));
}

/** Older words to go over: the shakiest, with enough chance that they aren't
 *  always the same. Mastered ones take turns with the rest, which would crowd
 *  them out. */
export function pickRefresh(
  words: CollectedWord[],
  size: number,
  now: number = Date.now(),
  random: () => number = Math.random,
): CollectedWord[] {
  const order = words
    .filter((w) => canRefresh(w, now))
    .map((w) => ({ w, at: sureness(w, now) + random() * 30 }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.w);
  const piles = [order.filter((w) => w.mastery !== 'mastered'), order.filter((w) => w.mastery === 'mastered')];
  const dealt: CollectedWord[] = [];
  for (let i = 0; dealt.length < size && piles.some((p) => p.length > 0); i++) {
    const next = piles[i % 2].shift();
    if (next) dealt.push(next);
  }
  return dealt;
}

/** Cards to study: what was missed, the latest first, then what was a struggle,
 *  the hardest first, as the likeliest to be unknown. */
export function pickCards(words: CollectedWord[], size: number, now: number = Date.now()): CollectedWord[] {
  const missed = (w: CollectedWord) => Number(studyReason(w) === 'missed');
  return words
    .filter((w) => toStudy(w, now))
    .sort(
      (a, b) =>
        missed(b) - missed(a) ||
        (missed(a) ? 0 : wordLevel(b.word) - wordLevel(a.word)) ||
        lastSeen(b) - lastSeen(a),
    )
    .slice(0, size);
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

/** Hours that have to pass as well as the date. */
const NIGHT = 8;
/** When a night is over, for this rule. Not midnight: up past it, a player
 *  hasn't slept yet, and what they solve at half past twelve is still tonight. */
const MORNING = 4;

/**
 * When the player has slept on a word: the next morning, and no sooner than
 * eight hours after last seeing it. The date alone would let someone solve at
 * ten to midnight and recall it at twenty past. A flat day would make someone
 * who plays in the evening and again in the morning wait until the evening.
 */
export function sleptAt(w: CollectedWord): number {
  const seen = lastSeen(w);
  const d = new Date(seen);
  const today = d.getHours() < MORNING ? 0 : 1;
  const morning = new Date(d.getFullYear(), d.getMonth(), d.getDate() + today, MORNING).getTime();
  return Math.max(morning, seen + NIGHT * 3_600_000);
}

/**
 * Whether the word was news to this player. Its crossings filling it in proves
 * nothing: they were never asked. So unless they have shown they didn't know
 * it, only words that few people know get the benefit of the doubt.
 */
export const wasNews = (w: CollectedWord): boolean =>
  !!w.missed || ((w.mastery === 'new' || w.mastery === 'learning') && wordLevel(w.word) >= 4);

/**
 * Whether recalling this word now would come too soon to call it mastered. A
 * word just learned may be gone by morning. But one that was only ever filled in
 * by its crossings wasn't learned at all, so knowing it counts in full.
 */
export const waitsForMorning = (w: CollectedWord, now: number = Date.now()): boolean =>
  w.mastery !== 'mastered' && now < sleptAt(w) && (w.mastery !== 'new' || wasNews(w) || !!w.carded);

/** What a word has to do next, and when it can. */
export function nextStep(w: CollectedWord, now: number = Date.now()): string {
  if (w.mastery === 'mastered') return "Mastered. If it fades, a quiz will check it's still there.";
  const what = [
    'pick its meaning',
    'complete a sentence with it',
    'recall it from its meaning, and it\'s mastered',
  ][stage(w)];
  const at = readyAt(w)!;
  const when = quizReady(w, now)
    ? 'Ready now'
    : at - now <= QUIZ_WAIT * 60_000
    ? `Ready in ${Math.ceil((at - now) / 60_000)} min`
    : localISODate(new Date(at)) === localISODate(new Date(now))
    ? `Ready in ${Math.ceil((at - now) / 3_600_000)} hours`
    : 'Ready tomorrow';
  return `Next in a quiz: ${what}. ${when}.`;
}

/** Strong words a quiz could master right now. */
export const toMaster = (words: CollectedWord[], now: number = Date.now()): number =>
  words.filter((w) => w.mastery === 'strong' && quizReady(w, now)).length;

/** Strong words that have to wait, usually until tomorrow. */
export const masterLater = (words: CollectedWord[], now: number = Date.now()): number =>
  words.filter((w) => w.mastery === 'strong' && !quizReady(w, now)).length;
