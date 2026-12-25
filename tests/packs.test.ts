import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PACK_AT, packsFor } from '@/data/packs';
import {
  dailyId, getPuzzle, nextBonus, nextUp, openableId, packs, starterIds, tomorrowsPuzzle,
} from '@/data/puzzles';
import { addDays } from '@/data/corpus';

test('every pack has a price, and they rise', () => {
  assert.equal(packs().length, PACK_AT.length);
  assert.deepEqual([...PACK_AT].sort((a, b) => a - b), PACK_AT);
  assert.deepEqual([0, 14, 15, 39, 40, 9999].map(packsFor), [0, 0, 1, 1, 2, PACK_AT.length]);
});

test('packs can be paid for with words a player could have by then', () => {
  // Everything in the starters, plus the packs already open, plus two weeks.
  const sat = (ids: string[]) =>
    ids.flatMap((id) => getPuzzle(id).words.filter((w) => w.isSATVocab).map((w) => w.answer));
  const met = new Set(sat(starterIds()));
  PACK_AT.forEach((goal, i) => {
    const dailies = i * 10 * 8; // about eight new words a day, ten days a pack
    assert.ok(met.size + dailies >= goal * 1.2, `pack ${i + 1} at ${goal}: ${met.size} + ${dailies}`);
    sat(packs()[i]).forEach((w) => met.add(w));
  });
});

test('bonus puzzles open by id, from a link too, and never by a made-up one', () => {
  const [first] = packs()[0];
  assert.equal(getPuzzle(first).name, 'Pack 1 · Puzzle 1');
  assert.equal(getPuzzle(first).kind, 'bonus');
  assert.deepEqual(openableId(first, []), { id: first, expired: false });
  assert.equal(getPuzzle('pack-1-6').id, dailyId());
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
