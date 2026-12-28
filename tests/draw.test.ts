import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExtraPack, PackedPool, PackedPuzzle } from '@/data/corpus';
import { drawPack, filledUp, packsLeft, puzzlesHad } from '@/data/draw';
import type { DrawnPack } from '@/types/models';
import { getPuzzle, nextUp, openableId, pools, tagOf } from '@/data/puzzles';
import corpusJson from '../src/data/corpus.json';

// The app ships without a pool, so stand in one made of its dailies.
const dailies = (corpusJson as unknown as { puzzles: PackedPuzzle[] }).puzzles;
const of = (n: number) => dailies.filter((p) => p.g.length === n * n);
const pool: PackedPool = { key: 'medium', name: 'Medium', mix: { 11: 4, 15: 1 }, puzzles: [...of(11).slice(0, 18), ...of(15).slice(0, 5)] };
(globalThis as { __EXTRA_PACK?: ExtraPack }).__EXTRA_PACK = { clues: {}, sat: {}, pools: [pool] };

/** Repeatable, unlike Math.random. */
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const size = (id: string) => getPuzzle(id).size.cols;
const NONE = new Set<string>();

test('a pack has the same number of each size, a big one never first', () => {
  for (let seed = 1; seed < 40; seed++) {
    const { ids } = drawPack(pool, NONE, NONE, new Date(), dice(seed))!;
    assert.deepEqual(ids.map(size), [11, 11, 11, 11, 15]);
    assert.equal(new Set(ids).size, 5);
  }
  const two = { ...pool, mix: { 11: 6, 15: 2 } };
  assert.deepEqual(drawPack(two, NONE, NONE, new Date(), dice(3))!.ids.map(size), [11, 11, 11, 15, 11, 11, 11, 15]);
});

test('packs never repeat a puzzle, and stop when one cannot be filled', () => {
  // Solved from a friend's link, so not to be picked either.
  const solved = [{ puzzleId: 'medium-1' }, { puzzleId: 'starter-1' }];
  const drawn: DrawnPack[] = [];
  const random = dice(7);
  for (let i = 4; i > 0; i--) {
    assert.equal(packsLeft(pool, puzzlesHad(drawn, solved)), i);
    drawn.push(drawPack(pool, puzzlesHad(drawn, solved), NONE, new Date(), random)!);
  }
  const ids = drawn.flatMap((d) => d.ids);
  assert.equal(new Set(ids).size, 20);
  assert.ok(!ids.includes('medium-1'));
  // One 15 and one 11 are left over: not enough of the smaller ones.
  assert.equal(packsLeft(pool, puzzlesHad(drawn, solved)), 0);
  assert.equal(drawPack(pool, puzzlesHad(drawn, solved), NONE), undefined);
});

test('different players get different packs', () => {
  const packs = Array.from({ length: 20 }, (_, i) => drawPack(pool, NONE, NONE, new Date(), dice(i + 1))!.ids.join());
  assert.ok(new Set(packs).size > 15);
});

test('of a few hands, the one with the most new words wins', () => {
  const words = (id: string) => getPuzzle(id).words.flatMap((w) => (w.vocab ? [w.vocab] : []));
  const known = new Set(words('medium-2').concat(words('medium-3'), words('medium-4'), words('medium-5')));
  const fresh = (ids: string[]) => new Set(ids.flatMap(words).filter((w) => !known.has(w))).size;
  let better = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const kept = fresh(drawPack(pool, NONE, known, new Date(), dice(seed))!.ids);
    const first = fresh(drawPack(pool, NONE, new Set(Object.keys((corpusJson as unknown as { sat: object }).sat)), new Date(), dice(seed))!.ids);
    assert.ok(kept >= first);
    better += Number(kept > first);
  }
  assert.ok(better > 20);
});

test('a pool puzzle keeps its number, opens from a link and leads to the next in its pack', () => {
  assert.equal(pools().length, 1);
  const p = getPuzzle('medium-3');
  assert.deepEqual([p.id, p.name, p.kind, p.number, tagOf(p)], ['medium-3', 'Medium 11×11 #3', 'pool', 3, '#3']);
  // Numbers count within a size: the 19th of the pool is the first big one.
  assert.deepEqual([getPuzzle('medium-19').name, getPuzzle('medium-20').name], ['Medium 15×15 #1', 'Medium 15×15 #2']);
  assert.equal(tagOf(getPuzzle('starter-2')), 'Starter 2');
  assert.deepEqual(openableId('medium-3', []), { id: 'medium-3', expired: false });
  assert.notEqual(getPuzzle('medium-99').id, 'medium-99');
  const pack = ['medium-3', 'medium-9', 'medium-5'];
  assert.equal(nextUp(new Set(['medium-3']), 0, 'pool', undefined, pack), 'medium-9');
  assert.notEqual(nextUp(new Set(pack), 0, 'pool', undefined, pack), 'medium-3', 'on to other things when it is done');
});

test('a pack drawn when packs were smaller is filled up, once', () => {
  const small = drawPack({ ...pool, mix: { 11: 2, 15: 1 } }, NONE, NONE, new Date(), dice(5))!;
  const had = puzzlesHad([small], []);
  const full = filledUp(small, pool, had, dice(6));
  assert.deepEqual(full.ids.slice(0, 3), small.ids);
  assert.deepEqual([...full.ids.map(size)].sort(), [11, 11, 11, 11, 15]);
  assert.equal(new Set(full.ids).size, 5);
  assert.equal(filledUp(full, pool, puzzlesHad([full], []), dice(6)), full);
});
