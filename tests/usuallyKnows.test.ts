import assert from 'node:assert/strict';
import { test } from 'node:test';
import { satDefinitions, wordLevel } from '@/data/puzzles';
import { applyClaim, applySolve, applyUnsure, masterReady } from '@/data/retention';
import { assumeKnown, onTrust, usuallyKnows } from '@/game/usuallyKnows';
import type { CollectedWord, PuzzleCompletion, Solve } from '@/types/models';

const DAY = 86_400_000;
const T0 = new Date(2027, 0, 10, 12).getTime();
const words = satDefinitions().map(([w]) => w);
const easy = words.filter((w) => wordLevel(w) < 4);
const rare = words.filter((w) => wordLevel(w) >= 4);
const word = (w: string, o: Partial<CollectedWord> = {}): CollectedWord => ({
  id: w, userId: 'local', word: w, definition: 'd', mastery: 'familiar', retention: 100, reviewCount: 0,
  missed: false, doubt: null, collectedAt: new Date(T0).toISOString(), lastReviewAt: null, puzzleId: 'x', ...o,
});
const knew = (w: string) => applyClaim(word(w), T0);
const solve = (n: number, how: Record<string, Solve>, known: string[] = []) =>
  ({ puzzleId: `p${n}`, completedAt: new Date(T0 + n * DAY).toISOString(), result: { how, fresh: Object.keys(how), waits: [], best: [], remembered: [], known } }) as unknown as PuzzleCompletion;
const all = (ws: string[], h: Solve) => Object.fromEntries(ws.map((w) => [w, h]));

test('who nearly always knew the words that gave them trouble is taken to know the next', () => {
  const ten = easy.slice(0, 10);
  const how = all(ten, 'struggled');
  assert.ok(usuallyKnows(ten.map(knew), [solve(1, how)]));
  assert.ok(!usuallyKnows(ten.slice(0, 7).map(knew), [solve(1, all(ten.slice(0, 7), 'struggled'))]), 'seven are too few');
  const some = ten.map((w, i) => (i < 7 ? knew(w) : word(w)));
  assert.ok(!usuallyKnows([...some, ...easy.slice(10, 12).map(knew)], [solve(1, { ...how, ...all(easy.slice(10, 12), 'partly') }, ten.slice(0, 7))]), 'nine of twelve is not nearly always');
  // Someone still learning doesn't say so, and nothing changes for them.
  assert.ok(!usuallyKnows(ten.map((w) => word(w)), [solve(1, how)]));
  // Nor does a puzzle count whose results they said nothing in: there was no button once.
  assert.ok(usuallyKnows([...ten.map(knew), ...easy.slice(20, 40).map((w) => word(w))], [solve(1, how), solve(2, all(easy.slice(20, 40), 'struggled'))]));
});

test('it is only for words that are not rare, and that they got', () => {
  const mine = easy.slice(0, 10).map(knew);
  const done = [solve(1, all(easy.slice(0, 10), 'helped'))];
  assert.ok(assumeKnown(easy[50], 'struggled', mine, done));
  assert.ok(assumeKnown(easy[50], 'partly', mine, done));
  assert.ok(!assumeKnown(rare[0], 'struggled', mine, done));
  for (const how of ['sight', 'cold', 'crossings', 'revealed'] as Solve[]) assert.ok(!assumeKnown(easy[50], how, mine, done), how);
});

test('on trust a word is Strong, a puzzle masters it from the next day, and one struggle undoes it', () => {
  const w = word(easy[50], onTrust);
  assert.equal(w.mastery, 'strong');
  assert.ok(!masterReady(w, T0 + 3_600_000) && masterReady(w, T0 + DAY));
  assert.equal(applySolve(w, 'cold', T0 + DAY).mastery, 'mastered');
  assert.equal(applySolve(w, 'struggled', T0 + DAY).mastery, 'familiar');
});

test('the words taken on trust tell whether to go on with it', () => {
  const ten = easy.slice(0, 10);
  const later = easy.slice(50, 56);
  const done = [solve(1, all(ten, 'struggled')), solve(2, all(later, 'struggled'))];
  const waiting = later.map((w) => word(w, onTrust));
  assert.ok(usuallyKnows([...ten.map(knew), ...waiting], done), 'not yet tested, they say nothing');
  const wrong = waiting.map((w, i) => (i < 4 ? applySolve(w, 'struggled', T0 + 3 * DAY) : w));
  assert.ok(!usuallyKnows([...ten.map(knew), ...wrong], done), 'four of them not known after all');
  const owned = waiting.map((w, i) => (i < 4 ? applyUnsure(w, T0 + DAY) : w));
  assert.ok(!usuallyKnows([...ten.map(knew), ...owned], done), 'or they say so');
});
