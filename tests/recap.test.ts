import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pastWeeks, recapForFriends, recapForParent, recapOf, weekInWords, weekLabel, weekStart } from '@/data/recap';
import corpus from '@/data/corpus.json';
import { byRarity, rarityOf } from '@/data/rarity';
import { planReminders } from '@/data/reminders';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';

const solve = (...days: string[]): PuzzleCompletion => ({
  puzzleId: days[0], durationSeconds: 200, wordsCollected: 1, hints: 0, assisted: false,
  completedAt: `${days.at(-1)}T12:00:00`, days,
});
const word = (w: string, day: string, time = '12:00:00'): CollectedWord => ({
  id: w, userId: 'u', word: w, definition: `meaning of ${w.length}`, mastery: 'new', retention: 100,
  reviewCount: 0, collectedAt: new Date(`${day}T${time}`).toISOString(), lastReviewAt: null, puzzleId: day,
});

const taught = [...Object.keys(corpus.sat), ...corpus.arcane];

test('weeks start on Monday, including on Sundays and across a year', () => {
  assert.equal(weekStart('2026-12-21'), '2026-12-21'); // Monday
  assert.equal(weekStart('2026-12-27'), '2026-12-21'); // Sunday
  assert.equal(weekStart('2026-12-28'), '2026-12-28');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
  assert.equal(weekLabel('2026-12-21', '2026-12-27'), 'Dec 21 – 27');
  assert.equal(weekLabel('2026-12-28', '2027-01-03'), 'Dec 28 – Jan 3');
});

const completions = [
  solve('2026-12-20'), solve('2026-12-21'), solve('2026-12-21'), solve('2026-12-23'),
  solve('2026-12-27', '2026-12-28'), // finished after midnight, next week
];
const words = [
  word('BEFORE', '2026-12-20', '23:59:00'), word('TERSE', '2026-12-21', '00:01:00'),
  word('MAGNANIMOUS', '2026-12-23'), word('LUCID', '2026-12-27', '23:59:00'),
  word('AFTER', '2026-12-28', '00:01:00'),
];
const r = recapOf('2026-12-21', completions, words, { '2026-12-20': 9, '2026-12-22': 4, '2026-12-27': 2 });

test('only this week counts, down to the minute', () => {
  assert.deepEqual(r.words.map((w) => w.word).sort(), ['LUCID', 'MAGNANIMOUS', 'TERSE']);
  assert.deepEqual([r.puzzles, r.daysPlayed, r.reviews, r.wordsBefore], [3, 3, 6, 1]);
  assert.equal(r.days.map((d) => (d.solved ? 'x' : '.')).join(''), 'x.x...x');
});

test('friends get numbers and never the answers', () => {
  const text = recapForFriends(r, 4, 'https://x.test');
  assert.equal(text, "My Dexword week, Dec 21 – 27\n🟧⬜🟧⬜⬜⬜🟧\n3 puzzles solved · 3 words collected\n🔥 4-day streak\nPlay today's: https://x.test");
  for (const w of r.words) assert.ok(!text.includes(w.word));
});

test('a parent gets words, meanings and something to ask', () => {
  const text = recapForParent(r);
  assert.match(text, /I solved 3 crosswords and collected 3 vocab words\./);
  assert.match(text, /• MAGNANIMOUS: meaning of 11/);
  assert.match(text, /use one in a sentence/);
  const many = { ...r, words: Array.from({ length: 9 }, (_, i) => word(`W${i}`, '2026-12-21')) };
  assert.equal(recapForParent(many).match(/•/g)?.length, 6);
  assert.match(recapForParent(many), /The hardest ones:/);
});

test('an empty week is all zeros', () => {
  const none = recapOf('2026-11-02', completions, words, {});
  assert.deepEqual([none.puzzles, none.daysPlayed, none.words.length, none.reviews], [0, 0, 0, 0]);
});

test("Monday's reminder announces the recap, and only that Monday's", () => {
  const plan = planReminders(16, { count: 3, solvedToday: true }, new Date(2026, 11, 24, 18), '2026-12-28');
  const recaps = plan.filter((p) => /recap/.test(p.title));
  assert.deepEqual(recaps.map((p) => p.at.getDate()), [28]);
  assert.ok(planReminders(16, { count: 3, solvedToday: true }, new Date(2026, 11, 24, 18)).every((p) => !/recap/.test(p.title)));
});

test('a week is said in a sentence', () => {
  const week = { start: '2026-12-21', end: '2026-12-27', days: [], reviews: 0, wordsBefore: 0 };
  const words = (n: number) => Array.from({ length: n }, () => ({}) as never);
  const say = (daysPlayed: number, puzzles: number, n: number) => weekInWords({ ...week, daysPlayed, puzzles, words: words(n) });
  assert.equal(say(3, 5, 21), 'You played 3 days, solved 5 puzzles and collected 21 new words.');
  assert.equal(say(1, 1, 1), 'You played 1 day, solved 1 puzzle and collected 1 new word.');
  assert.equal(say(1, 2, 0), 'You played 1 day and solved 2 puzzles.');
  assert.match(say(0, 0, 0), /^Nothing solved yet/);
});

test('the hardest words of the week come first, by name of rarity', () => {
  const of = (rarity: string) => taught.filter((w) => rarityOf(w) === rarity);
  const [arcane, rare, common] = [of('Arcane')[0], of('Rare').slice(0, 2), of('Common').slice(0, 5)];
  const met = [...common, ...rare, arcane].map((w) => word(w, '2026-12-22'));
  met[6].mastery = 'mastered';
  const week = recapOf('2026-12-21', completions, met, {});
  assert.deepEqual(byRarity(week.words).map((g) => [g.rarity, g.words.length]), [['Arcane', 1], ['Rare', 2], ['Common', 5]]);
  // Of the two rare ones, the one they know leads.
  assert.deepEqual(week.words.slice(0, 2).map((w) => w.word), [arcane, rare[1]]);
  const text = recapForParent(week);
  assert.match(text, /8 vocab words, 1 already mastered\.\nBy difficulty: 1 arcane, 2 rare, 5 common\./);
  assert.ok(text.indexOf('Arcane (above and beyond the SAT)') < text.indexOf('\nRare\n'));
  assert.match(recapForFriends(week, 1), /✦ 1 arcane · 2 rare/);
});

test('earlier weeks are the finished ones with something in them, newest first', () => {
  const weeks = pastWeeks([solve('2026-12-02'), ...completions], words, {}, '2026-12-30');
  assert.deepEqual(weeks.map((w) => w.start), ['2026-12-21', '2026-12-14', '2026-11-30']);
  assert.deepEqual(pastWeeks([], [], {}, '2026-12-30'), []);
});
