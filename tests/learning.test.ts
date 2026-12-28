import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, daysBetween, isDate } from '@/data/corpus';
import { paceOf, rememberPace, speedOf } from '@/data/pace';
import { applyRecall, applyReview, isDue, pickQuiz, quizReady, retentionNow } from '@/data/retention';
import { buildShareText, challengeLink, parseChallenge, versus } from '@/data/share';
import { hourLabel, planReminders, suggestedHour } from '@/data/reminders';
import { lastWeek, monthOf, monthsPlayed, streakOf } from '@/data/streak';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';

const DAY = 86_400_000;
const T0 = Date.parse('2026-10-01T15:00:00Z');
const word: CollectedWord = {
  id: 'LUCID', userId: 'u', word: 'LUCID', definition: 'clear', mastery: 'new', retention: 100,
  reviewCount: 0, collectedAt: new Date(T0).toISOString(), lastReviewAt: null, puzzleId: '2026-10-01',
};
const dueAfter = (w: CollectedWord, days: number, from: number) =>
  isDue({ ...w, retention: retentionNow(w, from + days * DAY) });

test('a new word fades and is due the next day', () => {
  assert.equal(dueAfter(word, 0.1, T0), false);
  assert.equal(dueAfter(word, 1, T0), true);
});

test('spaced successes climb to mastered, with growing gaps', () => {
  let w = word;
  let now = T0;
  for (const [tier, gap] of [['familiar', 1], ['strong', 6], ['mastered', 14]] as const) {
    now += gap * DAY;
    assert.equal(dueAfter(w, 0, now), true, `due before ${tier}`);
    w = tier === 'mastered' ? applyRecall(w, true, now) : applyReview(w, true, now);
    assert.equal(w.mastery, tier);
  }
});

test('tapping "Got it" repeatedly in one sitting is not mastery', () => {
  let w = word;
  for (let i = 0; i < 6; i++) w = applyReview(w, true, T0 + i * 1000);
  assert.equal(w.mastery, 'new');
});

test('a miss and a recovery in the same minute is not progress', () => {
  let w = applyReview(word, true, T0);
  w = applyReview(w, false, T0 + 1000);
  w = applyReview(w, true, T0 + 2000);
  assert.equal(w.mastery, 'learning');
});

test('repeated quizzes work through every word before any repeats', () => {
  const at = (n: number) => T0 + (40 + n) * 60_000;
  let words = Array.from({ length: 20 }, (_, i) => ({ ...word, id: `W${i}`, word: `W${i}` }));
  const rounds: string[][] = [];
  for (let r = 0; r < 5; r++) {
    const asked = pickQuiz(words.filter((w) => quizReady(w, at(r)))).map((w) => w.word);
    rounds.push(asked);
    words = words.map((w) => (asked.includes(w.word) ? applyReview(w, true, at(r)) : w));
  }
  assert.deepEqual(rounds.map((r) => r.length), [6, 6, 6, 2, 0], 'then they all rest');
  assert.equal(new Set(rounds.flat()).size, 20);
});

test('checks on mastered words keep their place in a quiz, however many others there are', () => {
  const fresh = Array.from({ length: 9 }, (_, i) => ({ ...word, word: `N${i}` }));
  const old = [95, 80, 90, 85, 97].map((retention) => ({
    ...word, reviewCount: 2, lastReviewAt: word.collectedAt, mastery: 'mastered' as const, word: `R${retention}`, retention, check: true,
  }));
  const asked = (words: CollectedWord[]) => pickQuiz(words.filter((w) => quizReady(w, T0 + DAY))).map((w) => w.word);
  const strong = fresh.map((w) => ({ ...w, word: `S${w.word}`, mastery: 'strong' as const }));
  const checks = (words: CollectedWord[]) => asked(words).filter((w) => w.startsWith('R'));
  assert.deepEqual(checks([...old, ...fresh, ...strong]), ['R80', 'R85'], 'two of several, the most faded first');
  assert.deepEqual(checks([...old.slice(0, 2), ...fresh, ...strong]), ['R80'], 'or one of a few');
  assert.equal(asked([...old, ...fresh, ...strong]).filter((w) => w.startsWith('S')).length, 3, 'recall keeps its half');
  assert.deepEqual(checks([{ ...old[0], check: false }, ...fresh]), [], 'and never one whose turn it isn\'t');
});

test('a miss drops a tier and comes straight back', () => {
  const strong = { ...word, mastery: 'strong' as const, reviewCount: 3, lastReviewAt: word.collectedAt };
  const w = applyReview(strong, false, T0 + DAY);
  assert.equal(w.mastery, 'familiar');
  assert.equal(isDue(w), true);
});

const solved = (iso: string): PuzzleCompletion => ({
  puzzleId: iso, durationSeconds: 1, wordsCollected: 0, hints: 0, assisted: false, completedAt: `${iso}T18:00:00Z`, days: [iso],
});

/** 's' solved, '.' missed, starting 2026-10-01; the last character is today. */
const streakFor = (pattern: string) => {
  const day = (i: number) => addDays('2026-10-01', i);
  const done = [...pattern].flatMap((ch, i) => (ch === 's' ? [solved(day(i))] : []));
  return streakOf(done, day(pattern.length - 1));
};

test('a streak counts solved days, and today does not break it', () => {
  assert.equal(streakOf([], '2026-10-01').count, 0);
  assert.equal(streakFor('sss').count, 3);
  assert.deepEqual([streakFor('sss.').count, streakFor('sss.').savers], [3, 1], 'today is not over');
  const twice = streakOf([solved('2026-10-01'), solved('2026-10-01')], '2026-10-01');
  assert.equal(twice.count, 1, 'two puzzles in a day is one day');
  const late = { ...solved('2026-10-02'), days: ['2026-10-01', '2026-10-02'] };
  assert.equal(streakOf([late], '2026-10-02').count, 2, 'a solve across midnight');
});

test('a saver covers one missed day by itself, and keeps the count honest', () => {
  const s = streakFor('sss..');
  assert.deepEqual([s.count, s.savers, s.saved], [3, 0, ['2026-10-04']]);
  assert.equal(streakFor('sss.s').count, 4, 'the saved day adds nothing');
});

test('the streak ends once savers run out, and a fresh one starts with its own', () => {
  assert.equal(streakFor('sss...').count, 0);
  assert.equal(streakFor('s.s.s').count, 1, 'second miss had no saver');
  const again = streakFor('sss...s');
  assert.deepEqual([again.count, again.savers, again.saved, again.best], [1, 1, [], 3]);
});

test('every seventh day earns a saver, up to two', () => {
  const at7 = streakFor('sssssss');
  assert.deepEqual([at7.savers, at7.earnedToday], [2, true]);
  assert.equal(streakFor('ssssssss').earnedToday, false, 'only on the day');
  assert.deepEqual([streakFor('s'.repeat(14)).savers, streakFor('s'.repeat(14)).earnedToday], [2, false]);
  assert.equal(streakFor('sssssss..s').count, 8, 'two savers survive a lost weekend');
  assert.equal(streakFor('sssssss...s').count, 1);
});

test('the week strip shows what happened each day', () => {
  const s = [solved('2026-10-03'), solved('2026-10-04'), solved('2026-10-06')];
  assert.deepEqual(
    lastWeek(s, streakOf(s, '2026-10-07'), '2026-10-07').map((d) => d.state),
    ['missed', 'missed', 'solved', 'solved', 'saved', 'solved', 'open'],
  );
});

test('the calendar starts weeks on Monday and says what each day was', () => {
  const s = [solved('2026-10-03'), solved('2026-10-04'), solved('2026-10-06')];
  const days = monthOf('2026-10', s, streakOf(s, '2026-10-07'), '2026-10-07');
  // The 1st was a Thursday.
  assert.deepEqual(days.slice(0, 4), [null, null, null, { day: '2026-10-01', state: 'before' }]);
  assert.equal(days.filter(Boolean).length, 31);
  assert.deepEqual(days.slice(5, 12).map((d) => d!.state), ['solved', 'solved', 'saved', 'solved', 'open', 'ahead', 'ahead']);
  assert.deepEqual(monthsPlayed([solved('2026-11-30')], '2027-01-05'), ['2027-01', '2026-12', '2026-11']);
  assert.deepEqual(monthsPlayed([], '2027-01-05'), ['2027-01']);
});

test('reminders skip a finished day, mention the streak once, and run out', () => {
  const noon = new Date(2026, 9, 5, 12);
  const open = planReminders(16, { count: 5, solvedToday: false }, noon);
  assert.equal(open[0].at.getTime(), new Date(2026, 9, 5, 16).getTime());
  assert.match(open[0].body, /5-day streak/);
  assert.ok(open.slice(1).every((r) => !/streak/.test(r.body)), 'later ones cannot know');
  assert.equal(open.at(-1)!.at.getTime(), new Date(2026, 9, 19, 16).getTime(), 'two weeks, then quiet');

  const done = planReminders(16, { count: 5, solvedToday: true }, noon);
  assert.equal(done[0].at.getTime(), new Date(2026, 9, 6, 16).getTime());
  assert.match(done[0].body, /5-day streak/);
  const past = planReminders(7, { count: 0, solvedToday: false }, noon);
  assert.equal(past[0].at.getDate(), 6, 'never in the past');
  assert.doesNotMatch(past[0].body, /streak/);
  assert.deepEqual([suggestedHour(new Date(2026, 9, 5, 2)), suggestedHour(new Date(2026, 9, 5, 16)), suggestedHour(new Date(2026, 9, 5, 23))], [7, 16, 21]);
  assert.deepEqual([0, 7, 12, 16].map(hourLabel), ['12 AM', '7 AM', '12 PM', '4 PM']);
});

test('only real dates count as dates', () => {
  for (const d of ['2026-10-45', '2026-02-30', '2026-1-1', '', 'undefined']) assert.equal(isDate(d), false, d);
  assert.equal(isDate('2028-02-29'), true);
});

test('calendar arithmetic survives DST and leap days', () => {
  let d = '2026-01-01';
  for (let i = 1; i <= 900; i++) {
    const next = addDays(d, 1);
    assert.equal(daysBetween(d, next), 1);
    assert.equal(daysBetween('2026-01-01', next), i);
    d = next;
  }
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('a shared result asks a clue, and has no link unless one is configured', () => {
  const base = { name: 'Daily Puzzle #7', durationSeconds: 185, hints: 0, assisted: false, streak: 1, teasers: [] };
  const cold = { id: '7A', clue: 'Able to grasp', size: '10', kind: 'cold' } as const;
  const stuck = { id: '3D', clue: 'Get on', size: '3', kind: 'stuck' } as const;
  assert.equal(
    buildShareText({ ...base, difficulty: 'Hard', teasers: [cold, stuck], link: 'https://x.test/p' }),
    'LEXICON Daily Puzzle #7 · Hard\n⏱ 3:05 · no hints\n\n' +
      '🎯 Got this one straight from the clue:\n“Able to grasp” (10)\n\n' +
      '🤔 This one had me stuck for a while:\n“Get on” (3)\n\n' +
      'Got them? Type them in: https://x.test/p',
  );
  assert.match(buildShareText({ ...base, teasers: [cold], link: 'https://x.test/p' }), /Got it\? Type it in: https:\/\/x\.test\/p$/);
  assert.match(buildShareText({ ...base, link: 'https://x.test/p' }), /Can you beat me\? https/);
  assert.doesNotMatch(buildShareText({ ...base, teasers: [cold] }), /http|Type it in/);
  assert.doesNotMatch(buildShareText({ ...base, assisted: true }), /no hints/);
  const first = (o: object) => buildShareText({ ...base, ...o }).split('\n')[0];
  assert.equal(first({ name: 'Medium 9×9 #5', difficulty: 'Medium' }), 'LEXICON Medium 9×9 #5', 'not Medium twice');
  assert.equal(first({ name: 'Expert 5', difficulty: 'Expert', expert: true }), 'LEXICON Expert 5 🎓');
  assert.match(buildShareText({ ...base, expert: true }), /^LEXICON Daily Puzzle #7 · Expert/);
});

test('challenge links carry the time, and only sane times come back', () => {
  assert.equal(challengeLink('2026-12-24', 252, false, undefined, 'https://x.test/Crossword'), 'https://x.test/Crossword/puzzle/2026-12-24?beat=252');
  assert.equal(challengeLink('starter-12', 900, true, '7A', 'https://x.test'), 'https://x.test/puzzle/starter-12?beat=900&clues=expert&at=7A');
  assert.equal(challengeLink('2026-12-24', 252, false, '7A', undefined), undefined, 'no address, no link');
  assert.equal(parseChallenge('252'), 252);
  for (const bad of [undefined, '', '0', '-5', '1.5', '1e9', 'abc', '<b>']) assert.equal(parseChallenge(bad), undefined, String(bad));
  assert.equal(versus(200, 252), 'You beat your friend by 0:52!');
  assert.match(versus(300, 252), /0:48 faster/);
  assert.match(versus(252, 252), /dead heat/);
});

// ── Quiz speed ─────────────────────────────────────────────────
const later = T0 + 40 * DAY;
const tierAfter = (mastery: CollectedWord['mastery'], speed: 'quick' | 'steady' | 'slow', gotIt = true) =>
  applyReview({ ...word, mastery, reviewCount: 1, lastReviewAt: word.collectedAt }, gotIt, later, speed).mastery;

test('a quick answer moves a word further, a slow one holds it, neither masters it early', () => {
  assert.deepEqual((['new', 'learning', 'familiar', 'strong', 'mastered'] as const).map((m) => tierAfter(m, 'quick')),
    ['strong', 'strong', 'strong', 'strong', 'mastered']);
  assert.deepEqual((['new', 'learning', 'familiar', 'strong', 'mastered'] as const).map((m) => tierAfter(m, 'slow')),
    ['learning', 'learning', 'familiar', 'strong', 'mastered']);
  assert.equal(tierAfter('strong', 'quick', false), tierAfter('strong', 'slow', false), 'a miss is a miss');
  const same = applyReview({ ...word, mastery: 'learning', lastReviewAt: word.collectedAt }, true, T0 + 1000, 'quick');
  assert.equal(same.mastery, 'learning', 'speed does not get round the wait');
});

test('speed is judged against what there was to read', () => {
  const speed = (ms: number, chars: number, usual: number[] = []) => speedOf(paceOf(ms, chars), usual);
  // Four definitions, then one definition and four words.
  assert.deepEqual([4, 9, 30].map((s) => speed(s * 1000, 200)), ['quick', 'steady', 'slow']);
  assert.deepEqual([2.5, 5, 9, 15].map((s) => speed(s * 1000, 80)), ['quick', 'steady', 'steady', 'slow']);
});

test('a slow reader gets their own yardstick, a fast one keeps the credit', () => {
  const slowReader = Array(8).fill(2.5);
  assert.equal(speedOf(2.5, []), 'slow');
  assert.equal(speedOf(2.5, slowReader), 'steady');
  assert.equal(speedOf(1.2, slowReader), 'quick');
  assert.equal(speedOf(0.3, Array(20).fill(0.3)), 'quick');
  assert.equal(speedOf(2.5, [2.5, 2.5]), 'slow', 'two answers are not a habit');
});

test('stray taps and long absences say nothing', () => {
  assert.deepEqual([paceOf(200, 80), paceOf(600_000, 80)], [undefined, undefined]);
  assert.equal(speedOf(undefined, []), 'steady');
  assert.equal(Array.from({ length: 30 }, (_, i) => i).reduce(rememberPace, [] as number[]).length, 20);
});
