import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, daysBetween, isDate } from '@/data/corpus';
import { applyReview, isDue, retentionNow } from '@/data/retention';
import { buildShareText } from '@/data/share';
import { currentStreak } from '@/data/streak';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';

const DAY = 86_400_000;
const T0 = Date.parse('2026-10-01T15:00:00Z');
const word: CollectedWord = {
  id: 'LUCID', userId: 'u', word: 'LUCID', definition: 'clear', mastery: 'new', retention: 100,
  reviewCount: 0, collectedAt: new Date(T0).toISOString(), lastReviewAt: null, puzzleDate: '2026-10-01',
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

test('a miss drops a tier and comes straight back', () => {
  const strong = { ...word, mastery: 'strong' as const, reviewCount: 3, lastReviewAt: word.collectedAt };
  const w = applyReview(strong, false, T0 + DAY);
  assert.equal(w.mastery, 'familiar');
  assert.equal(isDue(w), true);
});

const solved = (iso: string): PuzzleCompletion => ({
  puzzleDate: iso, puzzleNumber: 1, durationSeconds: 1, wordsCollected: 0, hints: 0, assisted: false, completedAt: `${iso}T18:00:00Z`, days: [iso],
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
  const base = { title: 'Daily Puzzle', puzzleNumber: 7, durationSeconds: 185, hints: 0, assisted: false, streak: 1 };
  const text = buildShareText({ ...base, words: [{ isNew: true }, { isNew: false }] });
  assert.equal(text, 'LEXICON Daily Puzzle #7\n⏱ 3:05 · no hints\n🟨🟩\n2 SAT words, 1 new to me');
  assert.doesNotMatch(buildShareText({ ...base, assisted: true, words: [] }), /no hints/);
  assert.match(buildShareText({ ...base, words: [], url: 'https://example.com' }), /example\.com$/);
});
