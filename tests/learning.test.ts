import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, daysBetween, isDate } from '@/data/corpus';
import { applyReview, isDue, pickSession, retentionNow } from '@/data/retention';
import { buildShareText, challengeLink, parseChallenge, versus } from '@/data/share';
import { currentStreak } from '@/data/streak';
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
  for (const [tier, gap] of [['learning', 1], ['familiar', 2.5], ['strong', 6], ['mastered', 14]] as const) {
    now += gap * DAY;
    assert.equal(dueAfter(w, 0, now), true, `due before ${tier}`);
    w = applyReview(w, true, now);
    assert.equal(w.mastery, tier);
  }
  assert.equal(dueAfter(w, 25, now), false, 'mastered words stay away for weeks');
});

test('tapping "Got it" repeatedly in one sitting is not mastery', () => {
  let w = word;
  for (let i = 0; i < 6; i++) w = applyReview(w, true, T0 + i * 1000);
  assert.equal(w.mastery, 'learning');
});

test('a miss and a recovery in the same minute is not progress', () => {
  let w = applyReview(word, true, T0);
  w = applyReview(w, false, T0 + 1000);
  w = applyReview(w, true, T0 + 2000);
  assert.equal(w.mastery, 'learning');
});

test('repeated quizzes work through every unreviewed word before any repeats', () => {
  const at = (n: number) => T0 + n * 60_000;
  let words = Array.from({ length: 20 }, (_, i) => ({ ...word, id: `W${i}`, word: `W${i}` }));
  const rounds: string[][] = [];
  for (let r = 0; r < 7; r++) {
    const live = words.map((w) => ({ ...w, retention: retentionNow(w, at(r)) }));
    const asked = pickSession(live, 6).map((w) => w.word);
    rounds.push(asked);
    words = words.map((w) => (asked.includes(w.word) ? applyReview(w, true, at(r)) : w));
  }
  assert.equal(new Set(rounds.slice(0, 3).flat()).size, 18);
  assert.equal(new Set(rounds.slice(0, 4).flat()).size, 20, 'all 20 seen by round four');
  assert.deepEqual(rounds[3].slice(0, 2), ['W18', 'W19'], 'the unreviewed ones lead');
  for (let r = 1; r < 7; r++) {
    assert.deepEqual(rounds[r].filter((w) => rounds[r - 1].includes(w)), [], `round ${r + 1} is new`);
  }
});

test('two of six quiz spots go to fading words, even against a pile of new ones', () => {
  const fresh = Array.from({ length: 9 }, (_, i) => ({ ...word, word: `N${i}` }));
  const reviewed = { ...word, reviewCount: 2, lastReviewAt: word.collectedAt };
  const old = [55, 30, 45, 95].map((retention) => ({ ...reviewed, word: `R${retention}`, retention }));
  const quiz = (words: CollectedWord[], asked?: string[]) =>
    pickSession(words, 8, asked, T0 + DAY).slice(0, 6).map((w) => w.word);

  assert.deepEqual(quiz([...old, ...fresh]), ['N0', 'N1', 'N2', 'N3', 'R30', 'R45']);
  // Also right after a puzzle, which is when most people review.
  assert.deepEqual(quiz([...old, ...fresh], fresh.map((w) => w.word)).slice(4), ['R30', 'R45']);
  // Asking for fading words isn't padded with more of them.
  assert.deepEqual(quiz([...old, ...fresh], ['R55', 'R30']), ['R30', 'R55', 'N0', 'N1', 'N2', 'N3']);
  // Spots nobody needs go back to new words; a well-remembered one isn't fading.
  assert.deepEqual(quiz([old[3], ...fresh]), ['N0', 'N1', 'N2', 'N3', 'N4', 'N5']);
  const all = pickSession([...old, ...fresh], 13).map((w) => w.word);
  assert.equal(new Set(all).size, 13, 'nothing dropped or doubled');
});

test('words the player asked for lead until reviewed, then make way', () => {
  const old = { ...word, reviewCount: 2, lastReviewAt: word.collectedAt };
  const words = [{ ...old, word: 'A' }, { ...word, word: 'B' }, { ...word, word: 'C' }];
  const visit = T0 + DAY;
  assert.equal(pickSession(words, 2, ['A'], visit)[0].word, 'A');
  words[0] = applyReview(words[0], true, visit + 1000);
  assert.deepEqual(pickSession(words, 2, ['A'], visit).map((w) => w.word), ['B', 'C']);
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

test('streak counts back from today or yesterday and dies after a gap', () => {
  const run = ['2026-10-01', '2026-10-02', '2026-10-03'].map(solved);
  assert.equal(currentStreak(run, '2026-10-03'), 3);
  assert.equal(currentStreak(run, '2026-10-04'), 3, 'today is not over yet');
  assert.equal(currentStreak(run, '2026-10-05'), 0);
  assert.equal(currentStreak([...run, solved('2026-10-03')], '2026-10-03'), 3, 'two in a day is one');
  assert.equal(currentStreak([], '2026-10-03'), 0);
  const late = { ...solved('2026-10-05'), days: ['2026-10-04', '2026-10-05'] };
  assert.equal(currentStreak([...run, late], '2026-10-05'), 5, 'a solve across midnight');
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

test('shared text has no answers, and no link unless one is configured', () => {
  const base = { name: 'Daily Puzzle #7', durationSeconds: 185, hints: 0, assisted: false, streak: 1 };
  const text = buildShareText({ ...base, words: [{ isNew: true }, { isNew: false }] });
  assert.equal(text, 'LEXICON Daily Puzzle #7\n⏱ 3:05 · no hints\n🟨🟩\n2 SAT words, 1 new to me');
  assert.doesNotMatch(buildShareText({ ...base, assisted: true, words: [] }), /no hints/);
  assert.match(buildShareText({ ...base, words: [], link: 'https://x.test/puzzle/a?beat=9' }), /Can you beat me\? https:\/\/x\.test\/puzzle\/a\?beat=9$/);
});

test('challenge links carry the time, and only sane times come back', () => {
  assert.equal(challengeLink('2026-12-24', 252, 'https://x.test/Crossword'), 'https://x.test/Crossword/puzzle/2026-12-24?beat=252');
  assert.equal(challengeLink('2026-12-24', 252, undefined), undefined, 'no address, no link');
  assert.equal(parseChallenge('252'), 252);
  for (const bad of [undefined, '', '0', '-5', '1.5', '1e9', 'abc', '<b>']) assert.equal(parseChallenge(bad), undefined, String(bad));
  assert.equal(versus(200, 252), 'You beat your friend by 0:52!');
  assert.match(versus(300, 252), /0:48 faster/);
  assert.match(versus(252, 252), /dead heat/);
});
