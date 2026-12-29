import assert from 'node:assert/strict';
import { test } from 'node:test';
import { untilTomorrow } from '@/data/dates';
import { dailyId, expertIds, getPuzzle, nextStarter, openableId, starterIds } from '@/data/puzzles';
import { addDays } from '@/data/corpus';
import { gridOf } from '@/data/savedGames';
import { followed, isCurrent, isFirstMeeting, setAside, solveOf } from '@/data/solves';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import corpus from '../src/data/corpus.json';

test('the daily is the calendar day, held at the ends of the calendar', () => {
  assert.equal(dailyId('2000-01-01'), corpus.anchor);
  assert.equal(dailyId(corpus.anchor), corpus.anchor);
  const last = dailyId('2999-01-01');
  assert.equal(getPuzzle(corpus.anchor).id, corpus.anchor);
  assert.ok(last > corpus.anchor && last < '2999');
});

test('starters open by id; nonsense and future ids fall back to today', () => {
  assert.equal(getPuzzle('starter-1').name, 'Starter 1');
  assert.equal(getPuzzle('starter-12').kind, 'starter');
  const today = getPuzzle(dailyId()).id;
  for (const id of ['starter-13', 'starter-0', '', 'undefined', '2026-12-45', '2999-01-01']) {
    assert.equal(getPuzzle(id).id, today, id);
  }
});

test('a link opens recent dailies, tomorrow across time zones, and never the archive', () => {
  const today = addDays(corpus.anchor, 40);
  const open = (days: number, bank: string[] = []) => openableId(addDays(today, days), bank, today);
  for (const d of [0, -1, -7, 1]) assert.deepEqual(open(d), { id: addDays(today, d), expired: false });
  assert.deepEqual(open(-8), { id: today, expired: true });
  assert.deepEqual(open(-30, [addDays(today, -30)]).id, addDays(today, -30), 'unless it is already theirs');
  assert.deepEqual(open(2), { id: today, expired: false });
  assert.deepEqual(openableId('starter-4', [], today).id, 'starter-4');
  assert.deepEqual(openableId('nonsense', [], today), { id: today, expired: false });
});

test('the pack leads through its unsolved puzzles and then ends', () => {
  const ids = starterIds();
  assert.equal(nextStarter(new Set()), ids[0]);
  assert.equal(nextStarter(new Set([ids[0], ids[2]])), ids[1]);
  assert.equal(nextStarter(new Set(ids)), undefined);
});

test('countdown to the next daily', () => {
  assert.equal(untilTomorrow(new Date(2026, 11, 24, 18, 48)), '5h 12m');
  assert.equal(untilTomorrow(new Date(2026, 11, 24, 23, 59, 30)), '1m');
});

test('a solve belongs to its grid, not to the place the puzzle had', () => {
  const c = {
    puzzleId: 'expert-1', durationSeconds: 60, wordsCollected: 1, hints: 0, assisted: false,
    completedAt: '2026-12-25T10:00:00Z', days: ['2026-12-25'],
  };
  assert.ok(isCurrent({ ...c, grid: gridOf(getPuzzle('expert-1')) }));
  assert.ok(isCurrent({ ...c, puzzleId: 'starter-1' }), 'from before grids were noted');
  assert.ok(!isCurrent(c), 'but Experts have changed places since');
  // The first six had no grid noted. Those puzzles have left the shelf, so a solve of one
  // mustn't mark whatever has its number now.
  const first = [1, 2, 3, 4, 5, 6].map((n) => followed([{ ...c, puzzleId: `expert-${n}` }])[0]);
  assert.ok(!first.some(isCurrent));
  const old = { ...c, grid: 'other' };
  assert.ok(!isCurrent(old), 'the puzzle there was replaced');
  const aside = setAside(old);
  assert.notEqual(aside.puzzleId, 'expert-1');
  assert.ok(isCurrent(aside), 'and once aside it stays put');
  assert.deepEqual(aside.days, c.days, 'keeping its day for the streak');
});

test('a solve is found again when the shelf gets shorter', () => {
  const c = {
    puzzleId: 'expert-13', grid: gridOf(getPuzzle('expert-6')), durationSeconds: 60, wordsCollected: 1, hints: 0,
    assisted: false, completedAt: '2026-12-25T12:00:00Z', days: ['2026-12-25'],
  };
  assert.equal(followed([c])[0].puzzleId, 'expert-6');
  // One whose puzzle has gone still counts, under the number it had.
  const gone = [{ ...c, grid: 'gone' }];
  assert.equal(followed(gone), gone);
});

test('the Expert shelf goes from small to large', () => {
  const sizes = expertIds().map((id) => getPuzzle(id).size.cols);
  assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b));
});

test('a word from a puzzle since replaced was met before, though its number is the same', () => {
  // DRAMATIST came from the old Starter 6, and was then known on sight in the new one.
  const word = { word: 'DRAMATIST', puzzleId: 'starter-6', collectedAt: '2026-12-25T16:09:58Z' } as CollectedWord;
  const solve = { puzzleId: 'starter-6@old', grid: 'old', completedAt: '2026-12-25T16:10:00Z' } as PuzzleCompletion;
  assert.ok(!isFirstMeeting(word, 'starter-6', [solve]));
  assert.equal(solveOf(word, [solve]), solve);
  // One collected a moment ago, in the puzzle there now.
  const fresh = { ...word, collectedAt: '2026-12-29T17:32:00Z' };
  assert.ok(isFirstMeeting(fresh, 'starter-6', [solve]));
  assert.ok(!isFirstMeeting(fresh, 'starter-7', [solve]));
});
