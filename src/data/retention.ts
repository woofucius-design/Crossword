import type { CollectedWord, MasteryTier, Solve } from '@/types/models';
import { localISODate } from './dates';
import { isArcane, relativesOf, typedOnly, wordLevel } from './puzzles';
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

const WEEK = 7 * DAY;
const MOST_DOUBLINGS = 5;

/**
 * They told us they had it before the app, and nothing since has said otherwise. Such a
 * word needs far less practice than one learned here: it is checked less often, seldom
 * comes up as a card, and isn't what a puzzle is built from.
 */
export const saysKnew = (w: CollectedWord): boolean => !!w.knew?.yes && !w.knew.slipped;
const slipped = (w: CollectedWord): Pick<CollectedWord, 'knew'> => (w.knew?.yes ? { knew: { ...w.knew, slipped: true } } : {});

/**
 * How long a mastered word lasts goes by everything known about it. One missed at
 * some point, or that few people know, goes sooner. One the player had before the
 * app, everyday, or still there at earlier checks lasts longer.
 */
function halfLife(w: CollectedWord): number {
  if (w.mastery !== 'mastered') return HALF_LIFE[w.mastery];
  const kept = w.kept ?? 0;
  const level = wordLevel(w.word);
  const knew = saysKnew(w);
  const learnedHere = w.reviewCount > kept && !knew;
  return (
    HALF_LIFE.mastered *
    2 ** Math.min(kept, MOST_DOUBLINGS) *
    (w.missed && !knew ? 0.5 : 1) *
    (level >= 4 ? 0.6 : level <= 2 ? 1.5 : 1) *
    (learnedHere ? 1 : 2)
  );
}

const testedAt = (w: CollectedWord) => Date.parse(w.lastReviewAt ?? w.collectedAt);

const recall = (w: CollectedWord, now: number): number =>
  w.retention * 0.5 ** (Math.max(0, now - testedAt(w)) / DAY / halfLife(w));

/** Whole days since a timestamp. */
export function daysSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / DAY));
}

/**
 * Estimated recall right now. The stored `retention` is the value at the last
 * review; time does the rest.
 */
export function retentionNow(w: CollectedWord, now: number = Date.now()): number {
  return Math.round(recall(w, now));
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

/** Rested since it was last asked or seen, or its card was open. */
const restedAt = (w: CollectedWord) =>
  Math.max(lastSeen(w), w.lookedAt ? Date.parse(w.lookedAt) : 0) + QUIZ_WAIT * 60_000;

/**
 * The outcome of one multiple-choice question. Each level has its own test: picking what
 * the word means in a sentence takes it to Familiar, filling a blank with it to Strong.
 * Choosing goes no further: mastery takes coming up with the word, in a puzzle or, for the
 * few that no puzzle can hold, in applyRecall. A level is only earned once the word has
 * rested.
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
    ...(gotIt ? {} : slipped(w)),
    mastery: TIERS[next],
    // A miss stays below the due line so the word comes straight back.
    retention: gotIt ? 100 : DUE_BELOW - 10,
    reviewCount: w.reviewCount + 1,
    missed: w.missed || !gotIt,
    doubt: gotIt ? null : 'missed',
    shaky: false,
    kept: !gotIt ? 0 : w.mastery === 'mastered' && now - testedAt(w) >= WEEK ? (w.kept ?? 0) + 1 : w.kept,
    checkedAt: w.mastery === 'mastered' ? new Date(now).toISOString() : w.checkedAt,
    lastReviewAt: new Date(now).toISOString(),
  };
}

/**
 * Typing a word from its meaning, for those no puzzle can be built round. Right is mastered. A miss costs nothing, but
 * the answer has now been shown, so it can't be asked again until tomorrow. It is
 * one to study in the meantime.
 */
export function applyRecall(w: CollectedWord, right: boolean, now: number = Date.now()): CollectedWord {
  const at = new Date(now).toISOString();
  return right
    ? { ...w, ...STARTS_AT.sight, missed: false, shaky: false, doubt: null, reviewCount: w.reviewCount + 1, lastReviewAt: at }
    : { ...w, ...slipped(w), retention: Math.min(w.retention, DUE_BELOW - 10), missed: true, doubt: 'missed', seenAt: at };
}

/** Going over a word on a card. It is for learning, so it proves nothing and moves
 *  no level. But a player who says they know a word now may be right, so it is no
 *  longer one to study: a quiz finds out, soon, and a miss brings it back. */
export function applyStudy(w: CollectedWord, knew: boolean, now: number = Date.now()): CollectedWord {
  return {
    ...w,
    ...(knew ? {} : slipped(w)),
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

/** How long having met a word in a built puzzle, with its meaning in the results, makes
 *  knowing it no surprise. */
const LATELY = 30 * DAY;
export const metLately = (at: string | undefined, now: number = Date.now()): boolean => !!at && now - Date.parse(at) < LATELY;
/** The same solve by someone who was shown the word not long before: a step less sure. */
export const lessSure = (how: Solve): Solve => (how === 'sight' ? 'cold' : how === 'cold' ? 'partly' : how);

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
  // A mastered word that took work is slipping, or had a hard clue. It isn't a review
  // passed, which would put its next check off. A quiz tells which, and soon.
  if (w.mastery === 'mastered' && how !== 'sight' && how !== 'cold') {
    return { ...w, shaky: true, doubt: how === 'struggled' && studyReason(w) !== 'missed' ? 'struggled' : w.doubt };
  }
  const mastery = w.mastery === 'new' ? startsAt(w.word, how).mastery : w.mastery;
  if (how === 'helped') return { ...w, mastery };
  if (how === 'struggled') {
    return { ...w, mastery, doubt: studyReason(w) === 'missed' ? 'missed' : 'struggled' };
  }
  // Knowing it in a puzzle isn't one of the day's checks.
  const next = { ...applyReview(w, true, now), checkedAt: w.checkedAt };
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
 * have something to gain: a strong word is mastered in a puzzle, unless none can hold it,
 * and a mastered one waits for its turn to be checked. Expects words as the store serves
 * them.
 */
export function quizReady(w: CollectedWord, now: number = Date.now()): boolean {
  if (now < restedAt(w)) return false;
  if (w.mastery === 'mastered') return recheck(w);
  return w.mastery !== 'strong' || (typedOnly(w.word) && masterReady(w, now));
}

/** Whether coming up with a strong word now would master it: only after a night, since
 *  naming a word soon after reading its meaning proves nothing. */
export const masterReady = (w: CollectedWord, now: number = Date.now()): boolean =>
  w.mastery === 'strong' && now >= sleptAt(w);

/** 1 for a word from beyond the SAT, which waits behind the ones that are on it. */
const beyond = (w: CollectedWord) => Number(isArcane(w.word));

/** Mastered words a quiz checks in a day. */
export const CHECKS = 5;
/** Too sure of a word to ask: this little chance, in percent, that it is gone. */
const SURE_ENOUGH = 2.5;

/** A mastered word whose turn it is, or that they said on a card is gone. */
const recheck = (w: CollectedWord): boolean => !!w.check || w.doubt === 'missed';

/** When a mastered word can next be checked: a week after it was last tested, or four for
 *  one they knew before the app, not on a day it was seen, and with some chance that it has gone. */
const checkableAt = (w: CollectedWord): number =>
  // One that has just come slowly waits only for a night.
  w.shaky ? sleptAt(w) : Math.max(
    testedAt(w) + (saysKnew(w) ? 4 : 1) * WEEK,
    sleptAt(w),
    testedAt(w) + halfLife(w) * DAY * Math.log2(w.retention / (100 - SURE_ENOUGH)),
  );

/**
 * The mastered words to check today: of those that can be, the likeliest to have
 * gone. No word has a date of its own. Waiting out a month each would bring back
 * together everything mastered together, and tell an easy word from a shaky one
 * too late. As stored, not as served.
 */
export function checksFor(words: CollectedWord[], now: number = Date.now()): Set<string> {
  const day = (t: number) => localISODate(new Date(t));
  const done = words.filter((w) => w.checkedAt && day(Date.parse(w.checkedAt)) === day(now)).length;
  return new Set(
    words
      .filter((w) => w.mastery === 'mastered' && checkableAt(w) <= now)
      .map((w) => ({ w, left: recall(w, now) }))
      // Those that came slowly first. Words from beyond the SAT only when there is
      // nothing else to check.
      .sort((a, b) => Number(!!b.w.shaky) - Number(!!a.w.shaky) || beyond(a.w) - beyond(b.w) || a.left - b.left || lastSeen(a.w) - lastSeen(b.w))
      .slice(0, Math.max(0, CHECKS - done))
      .map(({ w }) => w.word),
  );
}

/** When it will be, if only time is needed. */
function readyAt(w: CollectedWord, now: number): number | undefined {
  if (w.mastery === 'strong' && !typedOnly(w.word)) return undefined;
  // Looking a word up puts recalling it off for as long as any question, not for a night:
  // browsing the collection shouldn't cost a day.
  if (w.mastery !== 'mastered') return w.mastery === 'strong' ? Math.max(sleptAt(w), restedAt(w)) : restedAt(w);
  const at = checkableAt(w);
  // It could be asked, but today's are chosen or done.
  if (at <= now) return recheck(w) ? undefined : new Date(new Date(now).setHours(24, 0, 0, 0)).getTime();
  // A check days away is nothing to count down to.
  return at - now <= DAY ? at : undefined;
}

/** When a quiz will next have something to ask, and how many words will be ready
 *  within half an hour of that. */
export function quizNext(
  words: CollectedWord[],
  now: number = Date.now(),
): { at: number; words: number } | undefined {
  const when = (from: CollectedWord[]) =>
    from.map((w) => readyAt(w, now)).filter((t): t is number => t !== undefined && t > now).sort((a, b) => a - b);
  const times = [
    ...when(words.filter((w) => w.mastery !== 'mastered')),
    ...when(words.filter((w) => w.mastery === 'mastered')).slice(0, CHECKS),
  ];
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

/** A word to study that a quiz is ready to have typed. Its card would give the answer
 *  away and cost the player a day, so the quiz gets it first. */
export const recallFirst = (w: CollectedWord, now: number = Date.now()): boolean =>
  !!studyReason(w) && stage(w) === 2 && quizReady(w, now);

export const toStudy = (w: CollectedWord, now: number = Date.now()): boolean =>
  !!studyReason(w) && !recallFirst(w, now);

/** Whether the player may see the word's quiz sentence complete. Completing it is
 *  what makes a word strong, and checks a mastered one that has faded. */
export const sentenceKnown = (w: CollectedWord): boolean =>
  w.mastery === 'strong' || (w.mastery === 'mastered' && !recheck(w));

/** How sure the app is of a word at each level, whatever its age. */
const SURE: Record<MasteryTier, number> = { new: 0.5, learning: 0.6, familiar: 0.75, strong: 0.9, mastered: 1 };

/**
 * How sure the app is that a word is still known, for its own use: about 0 to 125.
 * Time wears it down, and few people know a rare word to begin with. One seen in
 * the last day can wait its turn.
 */
const sureness = (w: CollectedWord, now: number): number =>
  100 * beyond(w) + w.retention * SURE[w.mastery] - 5 * (wordLevel(w.word) - 2) + (now - lastSeen(w) < DAY ? 25 : 0) + (saysKnew(w) ? 50 : 0);

/**
 * Whether going over a word now would do no harm. One to study has its own deck,
 * and a test due comes before its card. A strong word's is a puzzle, which its card
 * mustn't put off to another day either. For the levels before it a card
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
 *  the hardest first, as the likeliest to be unknown. Words from beyond the SAT
 *  come after all of those. */
export function pickCards(words: CollectedWord[], size: number, now: number = Date.now()): CollectedWord[] {
  const missed = (w: CollectedWord) => Number(studyReason(w) === 'missed');
  return words
    .filter((w) => toStudy(w, now))
    .sort(
      (a, b) =>
        beyond(a) - beyond(b) ||
        missed(b) - missed(a) ||
        (missed(a) ? 0 : wordLevel(b.word) - wordLevel(a.word)) ||
        lastSeen(b) - lastSeen(a),
    )
    .slice(0, size);
}

/** Questions in one quiz. */
export const QUIZ_LENGTH = 6;

/** Which of the three steps a word is up to: what it means, a blank to fill, or coming up
 *  with it, which is for a puzzle. */
export type Stage = 0 | 1 | 2;
export const stage = (w: Pick<CollectedWord, 'mastery'>): Stage =>
  w.mastery === 'strong' ? 2 : w.mastery === 'new' || w.mastery === 'learning' ? 0 : 1;

/** The kinds of question, with checks on mastered words apart from the sentences
 *  that take a word to Strong. */
const CHECK = 3;

/** A blank first when there is one, as the step nearer to the end. The few words to type
 *  can be mastered here, so one goes before anything. */
const TURNS = [2, 1, 0, 1, 0, 1];

/**
 * A quiz, from the words that are ready: always a mix, dealt in turn so that
 * whatever there is most of can't crowd out the rest. When one kind runs out the
 * others fill in.
 */
export function pickQuiz(ready: CollectedWord[]): CollectedWord[] {
  const order = reviewOrder(ready);
  const isCheck = (w: CollectedWord) => w.mastery === 'mastered';
  const piles = [0, 1, 2]
    .map((s) => order.filter((w) => !isCheck(w) && stage(w) === s))
    .concat([order.filter(isCheck)]);
  // A check takes one turn, or two when there are several.
  const checks = piles[CHECK].length;
  const turns = checks > 2 ? [2, 1, 0, CHECK, 1, CHECK] : checks > 0 ? [2, 1, 0, CHECK, 1, 0] : TURNS;
  const dealt = turns.map((s) => piles[s].shift()).filter((w): w is CollectedWord => !!w);
  // Turns nobody could take, shared out from the start of the train.
  while (dealt.length < QUIZ_LENGTH && piles.some((p) => p.length > 0)) {
    // More checks only once there is nothing left to learn.
    const learning = piles.slice(0, CHECK).filter((p) => p.length > 0);
    for (const p of learning.length > 0 ? learning : [piles[CHECK]]) if (p.length > 0 && dealt.length < QUIZ_LENGTH) dealt.push(p.shift()!);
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
export function nextStep(word: CollectedWord, now: number = Date.now(), looking = false): string {
  // With its card open, it is being seen this minute.
  const w = looking ? { ...word, lookedAt: new Date(now).toISOString() } : word;
  if (w.mastery === 'mastered' && w.shaky) return 'Mastered, but it came slowly last time. A quiz will check it soon.';
  if (w.mastery === 'mastered') return 'Mastered. A quiz will check now and then that you still know it.';
  const forPuzzle = w.mastery === 'strong' && !typedOnly(w.word);
  const what = [
    'pick what it means in a sentence',
    'fill in a blank with it',
    'type it from its meaning, and it\'s mastered',
  ][stage(w)];
  const at = forPuzzle ? sleptAt(w) : readyAt(w, now)!;
  const when = (forPuzzle ? masterReady(w, now) : quizReady(w, now))
    ? 'Ready now'
    : at - now <= QUIZ_WAIT * 60_000
    ? `Ready in ${Math.ceil((at - now) / 60_000)} min${looking ? ', since this card gives it away' : ''}`
    : localISODate(new Date(at)) === localISODate(new Date(now))
    ? `Ready in ${Math.ceil((at - now) / 3_600_000)} hours`
    : 'Ready tomorrow';
  return forPuzzle
    ? `Next: get it in a puzzle, mostly from its clue, and it's mastered. ${when}.`
    : `Next in a quiz: ${what}. ${when}.`;
}

/** Strong words that could be mastered right now. */
export const toMaster = (words: CollectedWord[], now: number = Date.now()): number =>
  words.filter((w) => masterReady(w, now)).length;

/** Strong words that have to wait, usually until tomorrow. */
export const masterLater = (words: CollectedWord[], now: number = Date.now()): number =>
  words.filter((w) => w.mastery === 'strong' && !masterReady(w, now)).length;
