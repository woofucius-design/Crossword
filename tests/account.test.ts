import { askToSave } from '@/account/ask';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { oldEnough, parseYear } from '@/account/age';
import { canonical, mergeGames, mergeProgress, parseProgress, type Progress } from '@/account/progress';
import { syncProgress } from '@/account/sync';
import { learnedHere } from '@/game/remembered';
import type { CollectedWord, PuzzleCompletion, UserProfile } from '@/types/models';

const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 9, day, hour)).toISOString();
const profile = (username: string, updatedAt?: string): UserProfile => ({
  id: 'local', username, avatar: 'owl', goal: '1400+', testDate: 'unsure',
  streak: 0, createdAt: at(1), updatedAt,
});
const word = (w: string, o: Partial<CollectedWord> = {}): CollectedWord => ({
  id: w, userId: 'local', word: w, definition: 'd', mastery: 'new', retention: 100, reviewCount: 0,
  collectedAt: at(1), lastReviewAt: null, puzzleId: 'starter-1', ...o,
});
const solve = (puzzleId: string, o: Partial<PuzzleCompletion> = {}): PuzzleCompletion => ({
  puzzleId, durationSeconds: 100, wordsCollected: 1, hints: 0, assisted: false, completedAt: at(1),
  days: ['2026-10-01'], ...o,
});
const progress = (o: Partial<Progress> = {}): Progress => ({
  profile: profile('Player'), onboarded: false, collectedWords: [], completions: [], bank: [],
  reviewLog: {}, packs: 0, drawn: [], ...o,
});

test('each device brings what the other lacks', () => {
  const m = mergeProgress(
    progress({ collectedWords: [word('A')], completions: [solve('p1')], bank: ['2026-10-01'] }),
    progress({ collectedWords: [word('B')], completions: [solve('p2')], bank: ['2026-10-02'] }),
  );
  assert.deepEqual(m.collectedWords.map((w) => w.word), ['A', 'B']);
  assert.deepEqual(m.completions.map((c) => c.puzzleId), ['p1', 'p2']);
  assert.deepEqual(m.bank, ['2026-10-02', '2026-10-01']);
});

test('the latest review wins, even when it went badly', () => {
  const strong = word('A', { mastery: 'strong', reviewCount: 5, lastReviewAt: at(3), collectedAt: at(2) });
  const missed = word('A', { mastery: 'learning', retention: 60, reviewCount: 2, lastReviewAt: at(4), collectedAt: at(1) });
  const [w] = mergeProgress(progress({ collectedWords: [strong] }), progress({ collectedWords: [missed] })).collectedWords;
  assert.deepEqual([w.mastery, w.retention, w.reviewCount, w.collectedAt], ['learning', 60, 5, at(1)]);
});

test('the first solve is the result, but both days count for the streak', () => {
  const first = solve('p', { durationSeconds: 300, completedAt: at(1) });
  const again = solve('p', { durationSeconds: 50, completedAt: at(2), days: ['2026-10-02'] });
  const [c] = mergeProgress(progress({ completions: [again] }), progress({ completions: [first] })).completions;
  assert.deepEqual([c.durationSeconds, c.days], [300, ['2026-10-01', '2026-10-02']]);
});

test('a chosen profile beats a guest one, and the later edit beats the earlier', () => {
  const guest = progress();
  const sam = progress({ profile: profile('Sam', at(1)), onboarded: true });
  const samuel = progress({ profile: profile('Samuel', at(5)), onboarded: true });
  assert.equal(mergeProgress(guest, sam).profile.username, 'Sam');
  assert.equal(mergeProgress(sam, guest).profile.username, 'Sam');
  assert.equal(mergeProgress(samuel, sam).profile.username, 'Samuel');
});

// Whatever two devices did, in whatever order they sync, they must agree.
let seed = 7;
const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const randomProgress = (): Progress =>
  progress({
    onboarded: rnd(2) === 1,
    profile: profile(`U${rnd(3)}`, at(1 + rnd(9), rnd(24))),
    collectedWords: ['A', 'B', 'C', 'D'].filter(() => rnd(2)).map((w) =>
      word(w, {
        reviewCount: rnd(6), retention: rnd(100), collectedAt: at(1 + rnd(9), rnd(24)),
        lastReviewAt: rnd(3) ? at(1 + rnd(9), rnd(24)) : null, mastery: (['new', 'learning', 'strong'] as const)[rnd(3)],
      })),
    completions: ['p', 'q', 'r'].filter(() => rnd(2)).map((id) =>
      solve(id, { completedAt: at(1 + rnd(9), rnd(24)), durationSeconds: rnd(900), days: [`2026-10-0${1 + rnd(9)}`] })),
    packs: rnd(4),
    drawn: Array.from({ length: rnd(3) }, () => ({ pool: 'medium', ids: [`medium-${rnd(9)}`], at: at(1 + rnd(5)) })),
    bank: [1, 2, 3].filter(() => rnd(2)).map((d) => `2026-10-0${d}`),
    reviewLog: Object.fromEntries([1, 2, 3].filter(() => rnd(2)).map((d) => [`2026-10-0${d}`, rnd(20)])),
  });

test('merging is stable: any order, any number of times, nothing lost', () => {
  for (let i = 0; i < 3000; i++) {
    const [a, b, c] = [randomProgress(), randomProgress(), randomProgress()];
    const ab = mergeProgress(a, b);
    assert.equal(canonical(mergeProgress(ab, b)), canonical(ab), 'repeating changes nothing');
    assert.equal(canonical(mergeProgress(ab, ab)), canonical(ab));
    const words = (p: Progress) => p.collectedWords.map((w) => w.word);
    assert.deepEqual([...new Set([...words(a), ...words(b)])].sort(), words(ab).sort());
    assert.equal(canonical(mergeProgress(b, a)), canonical(ab), 'order of two');
    assert.equal(canonical(mergeProgress(ab, c)), canonical(mergeProgress(a, mergeProgress(b, c))), 'order of three');
  }
});

test('junk from the server is dropped, not crashed on', () => {
  const local = progress({ profile: profile('Sam'), onboarded: true });
  for (const junk of [null, 'x', 5, [], { collectedWords: 'no', completions: [null, {}, { puzzleId: 1 }], bank: [3], reviewLog: { a: 'b' } }]) {
    const p = parseProgress(junk, local);
    assert.deepEqual([p.collectedWords, p.completions, p.bank, p.reviewLog], [[], [], [], {}]);
    assert.equal(mergeProgress(local, p).profile.username, 'Sam');
  }
});

/** Just enough of the database client: one row, with versions. */
function fakeDb(row: { data: unknown; version: number } | null, beforeWrite?: (n: number) => void) {
  const db = { row, writes: 0 };
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row && structuredClone(db.row), error: null }) }) }),
      insert: async (r: { data: unknown }) => {
        beforeWrite?.(++db.writes);
        if (db.row) return { error: { code: '23505' } };
        db.row = { data: r.data, version: 1 };
        return { error: null };
      },
      update: (r: { data: unknown; version: number }) => ({
        eq: () => ({
          eq: (_: string, version: number) => ({
            select: async () => {
              beforeWrite?.(++db.writes);
              if (db.row!.version !== version) return { data: [], error: null };
              db.row = r;
              return { data: [{ version: r.version }], error: null };
            },
          }),
        }),
      }),
    }),
  };
  return { db, client: client as never };
}

test('a write by another device mid-sync is merged, never overwritten', async () => {
  const other = progress({ collectedWords: [word('PHONE')] });
  const t = fakeDb({ data: progress(), version: 1 }, (n) => {
    if (n === 1) t.db.row = { data: other, version: 2 };
  });
  const out = await syncProgress(t.client, 'u', progress({ collectedWords: [word('LAPTOP')] }));
  assert.deepEqual(out.collectedWords.map((w) => w.word), ['LAPTOP', 'PHONE']);
  assert.equal(canonical(t.db.row!.data), canonical(out));
  assert.equal(t.db.row!.version, 3);
});

test('two devices creating the account at once both survive', async () => {
  const t = fakeDb(null, (n) => {
    if (n === 1) t.db.row = { data: progress({ bank: ['2026-10-09'] }), version: 1 };
  });
  const out = await syncProgress(t.client, 'u', progress({ bank: ['2026-10-01'] }));
  assert.deepEqual(out.bank, ['2026-10-09', '2026-10-01']);
});

test('nothing new means nothing written', async () => {
  const same = mergeProgress(progress({ collectedWords: [word('A')] }), progress());
  const t = fakeDb({ data: JSON.parse(JSON.stringify(same)), version: 4 });
  await syncProgress(t.client, 'u', same);
  assert.deepEqual([t.db.writes, t.db.row!.version], [0, 4]);
});

test('the age check never lets a twelve-year-old through', () => {
  const now = new Date(2026, 11, 24);
  assert.equal(oldEnough(11, 2013, now), true);
  assert.equal(oldEnough(12, 2013, now), false, 'their birthday may be next week');
  assert.equal(oldEnough(1, 2014, now), false);
  assert.deepEqual(['2010', '1800', '2099', '20', 'abcd'].map((y) => parseYear(y, now)), [2010, undefined, undefined, undefined, undefined]);
});

test('an account is suggested when there is something to lose, three times at most', () => {
  const at = (o: object) => askToSave({ declined: 0, solves: 0, words: 0, streak: 0, ...o }, '2027-01-05');
  assert.ok(!at({}), 'nothing yet');
  assert.ok(at({ solves: 1, words: 5 }), 'after the first puzzle');
  assert.ok(!at({ solves: 9, words: 400, declined: 1, declinedOn: '2027-01-05' }), 'not twice in a day, whatever they have');
  assert.deepEqual([at({ solves: 3, words: 20, declined: 1 }), at({ words: 40, declined: 1 }), at({ streak: 3, declined: 1 })], [false, true, true]);
  assert.deepEqual([at({ words: 60, streak: 4, declined: 2 }), at({ words: 120, declined: 2 }), at({ streak: 7, declined: 2 })], [false, true, true]);
  assert.ok(!at({ words: 900, streak: 60, declined: 3 }), 'then never again');
});

// ── Unfinished puzzles ─────────────────────────────────────────
const left = (letters: Record<string, string>) => ({ letters, seconds: 60, hints: 0, revealed: [], known: [], assisted: false, offBy: null, fresh: [] });
test('an unfinished puzzle carries on from wherever it was played last', () => {
  const now = Date.now();
  const laptop = { 'expert-6': { at: now - 9000, game: left({ '0,0': 'A' }) }, 'starter-2': { at: now - 500, game: left({ '0,0': 'B' }) } };
  const phone = { 'expert-6': { at: now - 1000, game: left({ '0,0': 'A', '0,1': 'C' }) } };
  const m = mergeGames(laptop, phone, now);
  assert.deepEqual(m['expert-6'], phone['expert-6']);
  assert.deepEqual(m['starter-2'], laptop['starter-2'], 'and one only on one of them is on both');
  assert.equal(canonical(mergeGames(phone, laptop, now)), canonical(m), 'whichever syncs first');
  assert.equal(canonical(mergeGames(m, m, now)), canonical(m));
  // Finished on the phone, it doesn't come back from the laptop. Begun again, it does.
  const done = { 'expert-6': { at: now - 100 } };
  assert.deepEqual(mergeGames(laptop, done, now)['expert-6'], done['expert-6']);
  const again = { 'expert-6': { at: now - 50, game: left({ '1,1': 'Z' }) } };
  assert.deepEqual(mergeGames(done, again, now)['expert-6'], again['expert-6']);
  assert.deepEqual(mergeGames({ old: { at: now - 90 * 86_400_000, game: left({}) } }, {}, now), {}, 'not for ever');
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`p${i}`, { at: now - i, game: left({}) }]));
  assert.deepEqual(Object.keys(mergeGames(many, {}, now)).slice(-1), ['p39'], 'the latest forty');
});

test('unfinished puzzles go to the server and nowhere else, and only sound ones come back', () => {
  assert.ok(!('games' in mergeProgress(progress(), progress())), 'the app has no copy in its own state');
  const g = { x: { at: Date.now(), game: left({ '0,0': 'Q' }) } };
  assert.deepEqual(mergeProgress(progress({ games: g }), progress()).games, g);
  const back = parseProgress({ games: { ...g, bad: { at: 'x' }, worse: { at: 1, game: { letters: 3 } }, none: null } }, progress());
  assert.deepEqual(Object.keys(back.games!), ['x']);
  assert.deepEqual(parseProgress({}, progress()).games, {}, 'from before there were any');
});

test('playing logged out and then logging in only ever helps a word', () => {
  const level = (account: Partial<CollectedWord>, guest: Partial<CollectedWord>) => {
    const [a, b] = [progress({ collectedWords: [word('A', account)] }), progress({ collectedWords: [word('A', guest)] })];
    const m = mergeProgress(a, b);
    assert.equal(canonical(mergeProgress(b, a)), canonical(m));
    assert.equal(canonical(mergeProgress(m, a)), canonical(m), 'and it stays that way');
    assert.equal(canonical(mergeProgress(m, b)), canonical(m));
    assert.equal(m.collectedWords[0].collectedAt, at(1), 'first met when it was');
    return m.collectedWords[0].mastery;
  };
  const guest = { collectedAt: at(9) };
  assert.equal(level({ mastery: 'mastered' }, { ...guest, mastery: 'learning' }), 'mastered', 'on sight, then a struggle');
  assert.equal(level({ mastery: 'mastered', lastReviewAt: at(3) }, { ...guest, mastery: 'learning' }), 'mastered');
  assert.equal(level({ mastery: 'learning', lastReviewAt: at(3) }, { ...guest, mastery: 'mastered' }), 'mastered', 'a struggle, then on sight');
  assert.equal(level({ mastery: 'strong', lastReviewAt: at(3) }, { ...guest, mastery: 'familiar', lastReviewAt: at(10) }), 'familiar', 'a quiz since then settles it');
  // An old copy, from before a quiz was missed, has nothing to add.
  assert.equal(level({ mastery: 'mastered' }, { collectedAt: at(1), mastery: 'learning', lastReviewAt: at(5) }), 'learning');
});

test('a word they say they knew all along is not one learned here, on any device', () => {
  const [on, off] = [word('A', { mastery: 'mastered', missed: true, knew: { yes: true, at: at(5) } }), word('A', { mastery: 'mastered', missed: true })];
  const m = mergeProgress(progress({ collectedWords: [on] }), progress({ collectedWords: [off] }));
  assert.equal(m.collectedWords[0].knew?.yes, true);
  const back = mergeProgress(m, progress({ collectedWords: [word('A', { mastery: 'mastered', missed: true, knew: { yes: false, at: at(6) } })] }));
  assert.equal(back.collectedWords[0].knew?.yes, false, 'and taking it back counts, being later');
  assert.ok(!('knew' in mergeProgress(progress({ collectedWords: [off] }), progress({ collectedWords: [off] })).collectedWords[0]));
  const solves = [solve('starter-1', { completedAt: at(2), result: { how: { A: 'struggled' }, fresh: ['A'], waits: [], best: [], remembered: [] } })];
  assert.equal(learnedHere([off], solves), 1);
  assert.equal(learnedHere([on], solves), 0);
});
