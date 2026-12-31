import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeProgress, type Progress } from '@/account/progress';
import {
  applyClaim, applyReview, applySolve, applyUnsure, masterReady, quizReady, saysKnew, studyReason, takeBack, toStudy,
} from '@/data/retention';
import { learnedWords } from '@/game/remembered';
import type { CollectedWord, PuzzleCompletion, Solve } from '@/types/models';

const DAY = 86_400_000;
const T0 = new Date(2027, 0, 10, 12).getTime();
const iso = (t: number) => new Date(t).toISOString();
const word = (o: Partial<CollectedWord> = {}): CollectedWord => ({
  id: 'VENAL', userId: 'local', word: 'VENAL', definition: 'd', mastery: 'learning', retention: 60, reviewCount: 0,
  missed: false, doubt: null, collectedAt: iso(T0), lastReviewAt: null, puzzleId: 'x', ...o,
});
const solve = (how: Solve) =>
  [{ puzzleId: 'x', completedAt: iso(T0 + 1000), result: { how: { VENAL: how }, fresh: [], waits: [], best: [], remembered: [] } }] as unknown as PuzzleCompletion[];

test('"I already knew it" skips the quizzes, and a puzzle has the last word, from the next day', () => {
  const w = applyClaim(word({ doubt: 'struggled' }), T0);
  assert.equal(w.mastery, 'strong');
  assert.ok(!quizReady(w, T0 + DAY) && !toStudy(w), 'no quiz and no card');
  assert.ok(!masterReady(w, T0 + 3_600_000) && masterReady(w, T0 + DAY), 'not the day its meaning was on screen');
  assert.equal(applySolve(w, 'sight', T0 + 3_600_000).mastery, 'strong');
  assert.equal(applySolve(w, 'cold', T0 + DAY).mastery, 'mastered');
});

test('one struggle is enough to undo a claim, though not a level that was earned', () => {
  const claimed = applySolve(applyClaim(word(), T0), 'struggled', T0 + DAY);
  assert.deepEqual([claimed.mastery, claimed.claimed, studyReason(claimed)], ['familiar', false, 'struggled']);
  assert.ok(!saysKnew(claimed), 'and it is no longer taken for one they had');
  assert.equal(applySolve(word({ mastery: 'strong', lastReviewAt: iso(T0) }), 'struggled', T0 + DAY).mastery, 'strong');
  // Once a puzzle has borne it out, it is like any other.
  const borne = applySolve(applyClaim(word(), T0), 'cold', T0 + DAY);
  assert.equal(applySolve(borne, 'struggled', T0 + 2 * DAY).mastery, 'mastered');
});

test('one they already knew is never one learned here, however it went at first', () => {
  const mastered = applySolve(applyClaim(word({ doubt: 'struggled' }), T0 + 4 * DAY), 'sight', T0 + 5 * DAY);
  assert.equal(mastered.mastery, 'mastered');
  assert.equal(learnedWords([mastered], solve('struggled')).length, 0);
  // Unless a puzzle shows otherwise after all, and they master it from there.
  const wrong = applySolve(applyClaim(word(), T0), 'struggled', T0 + DAY);
  assert.ok(wrong.knew?.slipped);
});

test('"I don\'t know it well" brings a Strong word back to cards and quizzes, and then it is learned here', () => {
  const w = applyUnsure(word({ mastery: 'strong', retention: 100, lastReviewAt: iso(T0) }), T0 + DAY);
  assert.deepEqual([w.mastery, studyReason(w), quizReady(w, T0 + 2 * DAY)], ['familiar', 'unsure', true]);
  const up = applySolve(applyReview(w, true, T0 + 2 * DAY), 'cold', T0 + 4 * DAY);
  assert.equal(up.mastery, 'mastered');
  assert.equal(learnedWords([up], solve('sight')).length, 1);
  // A common word counts as one to study too, because they say so.
  assert.equal(studyReason({ ...w, word: 'ABRUPT' }), 'unsure');
});

test('what they said, and taking it back, hold on every device', () => {
  const p = (w: CollectedWord) => ({ profile: {}, collectedWords: [w], completions: [], reviewLog: {}, bank: [], packs: 0, drawn: [], settings: {} }) as unknown as Progress;
  const level = (a: CollectedWord, b: CollectedWord) => mergeProgress(p(a), p(b)).collectedWords[0].mastery;
  const strong = word({ mastery: 'strong', lastReviewAt: iso(T0) });
  const unsure = applyUnsure(strong, T0 + DAY);
  assert.deepEqual([level(strong, unsure), level(unsure, strong)], ['familiar', 'familiar'], 'lower, being later');
  const was = word({ mastery: 'learning', lastReviewAt: iso(T0) });
  const claimed = applyClaim(was, T0 + DAY);
  const back = takeBack(was, T0 + DAY + 5000);
  assert.deepEqual([level(claimed, was), level(claimed, back), level(back, claimed)], ['strong', 'learning', 'learning']);
  assert.ok(!mergeProgress(p(claimed), p(back)).collectedWords[0].knew?.yes);
});
