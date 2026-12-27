import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeProgress } from '@/account/progress';
import { addDays } from '@/data/corpus';
import { canRescue, rescueOffer, rescueRequest, streakAfter } from '@/data/rescue';
import { lastWeek, streakOf } from '@/data/streak';
import type { PuzzleCompletion } from '@/types/models';

const day = (i: number) => addDays('2026-12-01', i);
const solved = (on: string, id = on, rescued?: string): PuzzleCompletion => ({
  puzzleId: id, durationSeconds: 1, wordsCollected: 0, hints: 0, assisted: false,
  completedAt: `${on}T18:00:00Z`, days: [on], rescued,
});
/** 's' solved, '.' missed; the last character is today. */
const history = (p: string) => ({
  done: [...p].flatMap((ch, i) => (ch === 's' ? [solved(day(i))] : [])),
  today: day(p.length - 1),
});

test('a missed day can be won back for three days, once, and only if it was missed', () => {
  const { done, today } = history('ss.ss.');
  const can = (i: number) => canRescue(day(i), done, today);
  assert.deepEqual([can(2), can(3), can(5), can(6)], [true, false, false, false], 'missed, solved, today, tomorrow');
  assert.equal(canRescue(day(2), done, day(6)), false, 'too late');
  assert.equal(canRescue(day(2), [...done, solved(today, day(2), day(2))], today), false, 'already won back');
  assert.equal(canRescue(day(2), [...done, solved(today, day(2))], today), false, 'already solved without help');
  assert.equal(canRescue('starter-1', done, today), false);
});

test('a rescued day counts as solved and brings the run back', () => {
  // Five days, a miss the saver covers, a second one that ends the run.
  const { done, today } = history('sssss...');
  assert.equal(streakOf(done, today).count, 0);
  const after = [...done, solved(today, day(6), day(6))];
  assert.deepEqual([streakOf(after, today).count, streakOf(after, today).solvedToday], [7, true]);
  assert.equal(streakAfter(day(6), done, today), 7, 'and that is what was promised');
  assert.equal(lastWeek(after, streakOf(after, today), today).at(-2)?.state, 'rescued');
});

test('help is offered only when it would bring a real streak back', () => {
  const offer = (p: string) => {
    const { done, today } = history(p);
    return rescueOffer(done, today);
  };
  assert.deepEqual(offer('sssss...'), { days: [day(6)], count: 6 }, 'one is enough, and the latest has most time');
  assert.deepEqual(offer('sssss....'), { days: [day(7), day(6)], count: 7 }, 'three missed, one saver');
  assert.equal(offer('sssss..'), undefined, 'the saver covered it');
  assert.equal(offer('s...'), undefined, 'one day is not a streak');
  assert.equal(offer('sssss......'), undefined, 'the first miss is out of reach');
  assert.equal(offer(''), undefined);
  assert.deepEqual(offer('sssss..s'), { days: [day(6)], count: 7 }, 'still worth it after starting again');
});

test('the request opens that day for a friend, and a rescue survives syncing', () => {
  const text = rescueRequest('2026-12-25', 12, 'https://x.test');
  assert.match(text, /Friday's/);
  assert.match(text, /12-day streak/);
  assert.match(text, /https:\/\/x\.test\/puzzle\/2026-12-25\?ask=1$/);
  assert.doesNotMatch(text, /beat=/, 'it must not work as a rescue for the one asking');
  assert.doesNotMatch(rescueRequest('2026-12-25', 12, ''), /http/);
  const base = { profile: { id: 'local', username: 'Player', avatar: 'owl', goal: '1400+', testDate: 'unsure', createdAt: '2026-12-01' }, onboarded: false, collectedWords: [], bank: [], drawn: [], reviewLog: {} };
  const a = { ...base, completions: [solved(day(3), day(1), day(1))] } as never;
  const b = { ...base, completions: [solved(day(3), day(1))] } as never;
  for (const [x, y] of [[a, b], [b, a]]) assert.equal(mergeProgress(x, y).completions[0].rescued, day(1));
});
