import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packGoal, packProgress, packsFor, packsOwed } from '@/data/packs';
import {
  dailyId, getPuzzle, nextBonus, nextUp, openableId, packs, starterIds, tomorrowsPuzzle,
} from '@/data/puzzles';
import { addDays } from '@/data/corpus';
import { gridOf } from '@/data/savedGames';
import { followed, isCurrent } from '@/data/solves';
import type { PuzzleCompletion } from '@/types/models';

test('packs open at round numbers, then every fifty words for as long as there are packs', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 19].map(packGoal), [10, 25, 50, 100, 150, 200, 900]);
  assert.deepEqual([0, 9, 10, 49, 50, 99, 100, 9999].map((n) => packsFor(n, 6)), [0, 0, 1, 2, 3, 3, 4, 6]);
  // The bar runs from the last pack to the next, not from zero.
  assert.deepEqual([packProgress(5, 0), packProgress(50, 3), packProgress(75, 3), packProgress(120, 3)], [0.5, 0, 0.5, 1]);
});

test('words mastered past the last pack made are not lost', () => {
  assert.deepEqual([200, 249, 250, 299, 300, 400].map((n) => packsOwed(n, 6)), [0, 0, 1, 1, 2, 4]);
  assert.equal(packsOwed(60, 6), 0, 'nor is one owed that is only locked');
  // Once two more are made, both open.
  assert.equal(packsFor(300, 8), 8);
});

test('packs can be paid for with words a player could have by then', () => {
  // Everything in the starters, plus the packs already open, plus two weeks.
  const sat = (ids: string[]) =>
    ids.flatMap((id) => getPuzzle(id).words.filter((w) => w.isSATVocab).map((w) => w.answer));
  const met = new Set(sat(starterIds()));
  packs().forEach((_, i) => {
    const goal = packGoal(i);
    const dailies = i * 10 * 8; // about eight new words a day, ten days a pack
    assert.ok(met.size + dailies >= goal * 1.2, `pack ${i + 1} at ${goal}: ${met.size} + ${dailies}`);
    sat(packs()[i]).forEach((w) => met.add(w));
  });
});

test('bonus puzzles open by id, from a link too, and never by a made-up one', () => {
  const [first] = packs()[0];
  assert.equal(getPuzzle(first).name, 'Pack 1 #1');
  assert.equal(getPuzzle(first).kind, 'bonus');
  assert.deepEqual(openableId(first, []), { id: first, expired: false });
  assert.equal(getPuzzle('pack-1-7').id, dailyId());
  assert.equal(getPuzzle('pack-99-1').id, dailyId());
});

test('only opened packs are offered, in order', () => {
  const ids = packs();
  assert.equal(nextBonus(new Set(), 0), undefined);
  assert.equal(nextBonus(new Set(), 1), ids[0][0]);
  assert.equal(nextBonus(new Set(ids[0]), 1), undefined);
  assert.equal(nextBonus(new Set(ids[0]), 2), ids[1][0]);
});

test('what comes next: finish the pack, then the daily, then anything open', () => {
  const today = dailyId();
  const starters = starterIds();
  const bonus = packs()[0];
  const done = (...ids: string[]) => new Set(ids);
  assert.equal(nextUp(done('starter-1'), 0, 'starter'), 'starter-2');
  assert.equal(nextUp(done(...starters), 0, 'starter'), today);
  assert.equal(nextUp(done(bonus[0]), 1, 'bonus'), bonus[1]);
  assert.equal(nextUp(done(...bonus), 1, 'bonus'), today);
  assert.equal(nextUp(done(today), 1, 'daily'), 'starter-1');
  assert.equal(nextUp(done(today, ...starters), 1, 'daily'), bonus[0]);
  assert.equal(nextUp(done(today, ...starters), 0, 'daily'), undefined);
});

test('tomorrow is a real puzzle, one day on', () => {
  const today = dailyId();
  assert.equal(tomorrowsPuzzle()?.id, addDays(today, 1));
});

test('every earned pack is six puzzles, building up to its hardest', () => {
  const RANK = { Easy: 1, Medium: 2, Hard: 3, Expert: 4 };
  const mixes = packs().map((ids) => ids.map((id) => RANK[getPuzzle(id).difficulty]).sort().join(''));
  assert.deepEqual(mixes.slice(0, 4), ['111222', '112223', '222333', '223333']);
  mixes.slice(4).forEach((m, i) => assert.equal(m, '223334', `pack ${i + 5}`));
  for (const ids of packs()) {
    const hard = ids.map((id) => RANK[getPuzzle(id).difficulty]);
    assert.ok(hard[0] <= hard[5], ids[0]);
  }
});

test('a solve goes with its puzzle when a pack is renumbered', () => {
  const solve = (puzzleId: string, of: string): PuzzleCompletion => ({
    puzzleId, grid: gridOf(getPuzzle(of)), durationSeconds: 100, wordsCollected: 1, hints: 0,
    assisted: false, completedAt: '2026-12-27T12:00:00Z', days: ['2026-12-27'],
  });
  // Solved as #2 and #3, before one was added in front of them.
  const moved = followed([solve('pack-2-2', 'pack-2-3'), solve('pack-2-3', 'pack-2-4'), solve('starter-1', 'starter-1')]);
  assert.deepEqual(moved.map((c) => c.puzzleId), ['pack-2-3', 'pack-2-4', 'starter-1']);
  assert.ok(moved.every(isCurrent));
  // A sample tried out before it went into a pack.
  assert.deepEqual(followed([solve('extra-5', 'pack-8-2')]).map((c) => c.puzzleId), ['pack-8-2']);
  // Settled ones are left alone, down to the same list.
  assert.equal(followed(moved), moved);
  // A grid that is gone has nowhere to go.
  const gone = [{ ...solve('pack-2-2', 'pack-2-3'), grid: 'gone' }];
  assert.equal(followed(gone), gone);
});
