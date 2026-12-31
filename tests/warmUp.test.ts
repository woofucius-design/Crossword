import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPuzzle, nextUp, starterIds } from '@/data/puzzles';
import { WARM_UP, warmingUp } from '@/game/warmUp';

const solved = (...ids: string[]) => ids.map((puzzleId) => ({ puzzleId }));

test('starters lead until a few are solved, or until anything else is', () => {
  assert.ok(warmingUp([]));
  assert.ok(warmingUp(solved('starter-1', 'starter-2')));
  assert.ok(!warmingUp(solved('starter-1', 'starter-2', 'starter-3')));
  assert.ok(!warmingUp(solved('2026-12-31')), 'a daily shows they can do one');
});

test('what someone warms up on is small and easy, and one leads to the next', () => {
  for (const id of starterIds().slice(0, WARM_UP)) {
    const p = getPuzzle(id);
    assert.deepEqual([p.size.rows, p.difficulty], [7, 'Easy'], id);
  }
  assert.equal(nextUp(new Set(['starter-1']), 1, 'starter'), 'starter-2');
});
