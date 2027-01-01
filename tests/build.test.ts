import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeProgress, type Progress } from '@/account/progress';
import { builtId, isBuilt, readBuilt, wordBank } from '@/data/built';
import { aboutWord, dims, getPuzzle, openableId, satDefinitions, sizeLabel, wordLevel } from '@/data/puzzles';
import { applyStudy, fading, lessSure, metLately, pickRefresh, saysKnew } from '@/data/retention';
import { build, related, runs, type Filled } from '@/game/build';
import { keyOf, vocabTag, wordCells } from '@/game/logic';
import { gameReducer, initialGame } from '@/game/useGame';
import { howSolved } from '@/game/evidence';
import { LEAST, orderFor, plansFor, standing, TO_UNLOCK } from '@/game/yours';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';

const DAY = 86_400_000;
/** The same numbers every time, so that a failure can be looked into. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const word = (w: string, o: Partial<CollectedWord> = {}): CollectedWord => ({
  id: w, userId: 'local', word: w, definition: 'd', mastery: 'learning', retention: 100, reviewCount: 0,
  collectedAt: new Date(Date.now() - 3 * DAY).toISOString(), lastReviewAt: null, puzzleId: 'starter-1', ...o,
});
const short = satDefinitions().map(([w]) => w).filter((w) => w.length >= 4 && w.length <= 7 && wordBank().words[w]);
const some = (seed: number, n: number) => {
  const r = seeded(seed);
  return [...short].map((w) => [r(), w] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, w]) => w);
};
/** About one draw of words in forty won't go in this shape. For a player the app then takes another. */
function tryMake(words: CollectedWord[], seed: number, need = LEAST) {
  const order = orderFor(words, []);
  const work = build({ ...order, need }, seeded(seed));
  let r = work.next();
  for (let i = 0; !r.done && i < 30_000; i++) r = work.next();
  if (!r.done) return undefined;
  const filled = r.value as Filled;
  return { order, filled, id: builtId(filled, new Map(order.entries.map((e) => [e.word, e.role])), seed) };
}
function make(words: CollectedWord[], seed: number, need = LEAST) {
  const made = tryMake(words, seed, need);
  assert.ok(made, 'built in reasonable time');
  return made;
}

test('a puzzle built for a player is a sound one, whoever they are', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const mine = some(seed, 24);
    const { order, id } = make(mine.map((w) => word(w)), seed);
    const p = getPuzzle(id);
    assert.equal(p.id, id);
    assert.equal(p.kind, 'built');
    const answers = p.words.map((w) => w.answer);
    assert.equal(new Set(answers).size, answers.length, 'no answer twice');
    assert.ok(answers.every((w) => w.length >= 3));
    for (const a of answers) for (const b of answers) if (a < b) assert.ok(!related(a, b), `${a} and ${b}`);
    const flat = p.solution.flat();
    assert.ok(flat.every((ch, i) => (ch === '#') === (flat[80 - i] === '#')), 'symmetrical');
    const clues = p.words.map((w) => w.clue.toLowerCase());
    assert.equal(new Set(clues).size, clues.length, 'no clue twice');
    const theirs = p.words.filter((w) => w.isSATVocab);
    assert.ok(theirs.filter((w) => order.targets.includes(w.answer)).length >= LEAST);
    assert.ok(theirs.every((w) => mine.includes(w.answer) && w.definition), 'only their own words count');
    assert.equal(vocabTag(p, theirs[0], false), '★ YOUR WORD');
    const strangers = p.words.filter((w) => w.stranger);
    assert.ok(strangers.length <= 3);
    for (const w of strangers) assert.ok(!mine.includes(w.answer) && !w.isSATVocab && !w.vocab && wordLevel(w.answer) < 4 && w.definition, w.answer);
    // Asked by the whole meaning, which says no other answer. The short clue is the hint.
    for (const w of [...theirs, ...strangers]) {
      assert.equal(w.clue.toLowerCase(), aboutWord(w.answer).definition!.toLowerCase());
      assert.notEqual(w.altClue?.toLowerCase(), w.clue.toLowerCase(), w.answer);
      const says: string[] = w.clue.toUpperCase().match(/[A-Z]{4,}/g) ?? [];
      assert.ok(!answers.some((x) => says.includes(x)), `${w.answer}: ${w.clue}`);
    }
    // Vocabulary passed off as an ordinary word would never be told of.
    const taught = new Set(satDefinitions().map(([w]) => w));
    for (const w of p.words) assert.ok(!taught.has(w.answer) || w.isSATVocab || w.stranger, w.answer);
  }
});

test('the id is the whole puzzle, and not one to read answers from', () => {
  const { filled, id } = make(some(3, 20).map((w) => word(w)), 3);
  assert.ok(isBuilt(id) && /^[a-z0-9-]+$/.test(id) && id.length < 140);
  const read = readBuilt(id)!;
  assert.equal(read.grid, filled.grid);
  for (const { word: w, clue } of read.answers) {
    assert.equal(clue, filled.clue.get(w));
    assert.ok(!id.includes(w.toLowerCase()) || w.length < 4, w);
  }
  assert.deepEqual(openableId(id, []), { id, expired: false });
  // From the address bar, so it can be anything.
  for (const bad of ['built-', 'built-1-abc-000', id.slice(0, -1), id.replace(/-[a-z0]{81}-/, `-${'q'.repeat(81)}-`), 'built-1-' + '0'.repeat(81) + '-0']) {
    assert.ok(!isBuilt(getPuzzle(bad).id), bad);
  }
  assert.equal(runs('.........', 3).length, 6);
});

test('it takes enough Strong words, and ones they have slept on', () => {
  const strong = (w: string, o: Partial<CollectedWord> = {}) => word(w, { mastery: 'strong', ...o });
  const words = some(5, TO_UNLOCK).map((w) => strong(w));
  assert.deepEqual(standing(words, []), { learning: 4, rested: 4, strong: 4, ready: 4, open: true, can: true });
  const three = [word(words[0].word), ...words.slice(1)];
  assert.equal(standing(three, []).open, false);
  const solved = [{ puzzleId: 'built-1-x-0' } as PuzzleCompletion];
  assert.equal(standing(three, solved).can, true, 'once open, mastering them does not close it');
  const today = words.map((w) => ({ ...w, seenAt: new Date().toISOString() }));
  assert.deepEqual(standing(today, solved), { learning: 4, rested: 0, strong: 4, ready: 0, open: true, can: false });
  const order = orderFor([...words, word(some(6, 60).find((w) => !words.some((x) => x.word === w))!, { seenAt: new Date().toISOString() })], []);
  assert.equal(order.targets.length, 4);
  assert.ok(!order.entries.some((e) => e.role === 'mine' && !order.targets.includes(e.word)), 'nor is one seen today used as fill');
});

test('Familiar words come after Strong ones, and Learning ones only when there are too few', () => {
  const [strong, familiar, learning] = [some(61, 30).slice(0, 5), some(61, 30).slice(5, 15), some(61, 30).slice(15, 25)];
  const list = (n: number) => [
    ...strong.map((w) => word(w, { mastery: 'strong' })), ...familiar.slice(0, n).map((w) => word(w, { mastery: 'familiar' })),
    ...learning.map((w) => word(w)), word(some(62, 60).find((w) => ![...strong, ...familiar, ...learning].includes(w))!, { mastery: 'new' }),
  ];
  const plenty = orderFor(list(10), []);
  assert.deepEqual(new Set(plenty.targets), new Set([...strong, ...familiar]));
  assert.ok(!plenty.entries.some((e) => learning.includes(e.word)), 'nor as fill');
  const few = orderFor(list(2), []);
  assert.equal(few.targets.length, 5 + 2 + 11, 'a short list needs them all');
  const turn = (w: string) => few.turn!.get(w)!;
  assert.ok(turn(strong[0]) < turn(familiar[0]) && turn(familiar[0]) < turn(learning[0]));
});

test('mastered words come back as fill, the ones that may be going before the others', () => {
  const at = (days: number) => ({ collectedAt: new Date(Date.now() - 90 * DAY).toISOString(), lastReviewAt: new Date(Date.now() - days * DAY).toISOString(), reviewCount: 2 });
  const [a, b, c, ...rest] = some(51, 8);
  const order = orderFor([
    word(a, { mastery: 'mastered', missed: true, ...at(60) }), word(b, { mastery: 'mastered', ...at(2) }),
    word(c, { mastery: 'mastered', shaky: true, ...at(2) }), ...rest.map((w) => word(w, { mastery: 'strong' })),
  ], []);
  const pull = (w: string) => order.entries.find((e) => e.word === w)!.pull!;
  assert.ok(!order.targets.some((w) => [a, b, c].includes(w)), 'it is not built round them');
  assert.ok(pull(a) > pull(b) && pull(c) > pull(b) && pull(rest[0]) > pull(a));
});

test('Strong words go in before the rest, as this is where they are mastered', () => {
  let strong = 0, others = 0, built = 0;
  for (let seed = 1; built < 6; seed++) {
    assert.ok(seed <= 8, 'most of them built in reasonable time');
    const mine = some(seed + 40, 24);
    const made = tryMake(mine.map((w, i) => word(w, { mastery: i < 12 ? 'strong' : 'learning' })), seed);
    if (!made) continue;
    built++;
    for (const w of getPuzzle(made.id).words) if (w.isSATVocab) mine.indexOf(w.answer) < 12 ? strong++ : others++;
  }
  assert.ok(strong > others * 2, `${strong} strong, ${others} others`);
});

test('a long word gets a puzzle of its own, wide and five rows deep', () => {
  // Almost nothing fits round the Q of ACQUIESCE or the J of DEJECTION: see docs/BACKLOG.md.
  const longs = satDefinitions().map(([w]) => w).filter((w) => w.length >= 9 && !['ACQUIESCE', 'DEJECTION'].includes(w));
  const r = seeded(8);
  for (let seed = 1; seed <= 14; seed++) {
    const long = longs[Math.floor(r() * longs.length)];
    const words = [word(long, { mastery: 'strong' }), ...satDefinitions().map(([w]) => w).filter((w) => w.length <= 6 && w.length > 2 && wordBank().words[w]).sort(() => r() - 0.5).slice(0, 24).map((w) => word(w))];
    const order = orderFor(words, [], Date.now(), { long });
    // Two of their words, or with an unlucky few the long one alone, as the app goes on to try.
    const go = (need: number) => {
      const work = build({ ...order, need }, r);
      let got = work.next();
      for (let i = 0; !got.done && i < 60_000; i++) got = work.next();
      return got.done && got.value ? got : undefined;
    };
    const two = go(2);
    const got = two ?? go(1)!;
    assert.ok(got, long);
    const id = builtId(got.value as Filled, new Map(order.entries.map((e) => [e.word, e.role])), seed);
    const p = getPuzzle(id);
    assert.equal(p.id, id, 'and its id brings it back');
    assert.deepEqual(p.size, { rows: 5, cols: long.length });
    assert.deepEqual([dims(p), sizeLabel(p)], [`${long.length}×5`, `Wide ${long.length}×5`]);
    const across = p.words.find((w) => w.answer === long)!;
    assert.deepEqual([across.row, across.col, across.isSATVocab], [2, 0, true]);
    const flat = p.solution.flat();
    assert.ok(flat.every((ch, i) => (ch === '#') === (flat[flat.length - 1 - i] === '#')), 'symmetrical');
    assert.ok(p.words.filter((w) => w.isSATVocab).length >= (two ? 2 : 1) && p.words.every((w) => w.length >= 3));
    assert.ok(p.words.filter((w) => w.length > 7).length === 1);
  }
});

test('the most awkward long words get one too, with every letter crossed', () => {
  for (const long of ['RELINQUISH', 'COLLOQUIAL', 'DISPROPORTIONATE']) {
    const words = [word(long, { mastery: 'strong' }), ...some(17, 14).map((w) => word(w))];
    const work = build({ ...orderFor(words, [], Date.now(), { long }), need: 1 }, seeded(5));
    let got = work.next();
    for (let i = 0; !got.done && i < 60_000; i++) got = work.next();
    const p = getPuzzle(builtId(got.value as Filled, new Map([[long, 'mine']]), 1));
    assert.deepEqual([p.size.cols, p.words.find((w) => w.answer === long)?.isSATVocab], [long.length, true]);
    const crossed = new Set(p.words.filter((w) => w.answer !== long).flatMap((w) => wordCells(w).map(keyOf)));
    assert.ok(wordCells(p.words.find((w) => w.answer === long)!).every((c) => crossed.has(keyOf(c))), long);
  }
});

test('it knows at once when nothing can go in, and says so', () => {
  const words = [word('RELINQUISH', { mastery: 'strong' }), ...some(17, 14).map((w) => word(w))];
  const order = orderFor(words, [], Date.now(), { long: 'RELINQUISH' });
  const work = build({ ...order, entries: order.entries.filter((e) => !e.word.includes('Q') || e.word === 'RELINQUISH'), need: 1 }, seeded(5));
  let got = work.next();
  let steps = 0;
  for (; !got.done && steps < 2000; steps++) got = work.next();
  assert.deepEqual([got.done, got.value], [true, undefined]);
});

test('eight letters fit in a square one with places for them', () => {
  const eight = satDefinitions().map(([w]) => w).filter((w) => w.length === 8 && wordBank().words[w]).slice(3, 7);
  const words = [...eight.map((w) => word(w, { mastery: 'strong' })), ...some(21, 20).map((w) => word(w))];
  const order = orderFor(words, [], Date.now(), 'eight');
  // With an unlucky few it goes on to try for one fewer, as the app does.
  const go = (need: number) => {
    const work = build({ ...order, need }, seeded(4));
    let got = work.next();
    for (let i = 0; !got.done && i < 60_000; i++) got = work.next();
    return got.value as Filled | undefined;
  };
  const p = getPuzzle(builtId((go(4) ?? go(3))!, new Map(order.entries.map((e) => [e.word, e.role])), 1));
  assert.deepEqual(p.size, { rows: 9, cols: 9 });
  assert.ok(p.words.some((w) => eight.includes(w.answer) && w.isSATVocab));
});

test('the kinds take turns, with something always to fall back on', () => {
  const strong = (w: string) => word(w, { mastery: 'strong' });
  const short = some(31, 10).map(strong);
  const kind = (n: number, words: CollectedWord[]) =>
    plansFor(words, Array.from({ length: n }, () => ({ puzzleId: 'built-1-x-0' }) as PuzzleCompletion)).map((p) => (typeof p.shape === 'object' ? 'wide' : p.shape));
  assert.deepEqual(kind(0, short), ['square']);
  const all = [...short, strong('BENEVOLENT'), strong('NOTWITHSTANDING'), strong(satDefinitions().find(([w]) => w.length === 8)![0])];
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => kind(n, all)[0]), ['wide', 'square', 'wide', 'eight', 'square', 'wide']);
  assert.ok([0, 1, 2, 3].every((n) => new Set(kind(n, all)).size === 3));
  assert.deepEqual(kind(0, [...short, word('BENEVOLENT')]), ['square'], 'a long word that is not Strong yet has the quiz first');
  assert.deepEqual(kind(0, [strong('BENEVOLENT')]), [], 'nor is one word enough');
});

test('a word is asked with a clue they have not had, when there is one', () => {
  const [p, w] = Array.from({ length: 12 }, (_, i) => getPuzzle(`starter-${i + 1}`))
    .flatMap((x) => x.words.map((y) => [x, y] as const))
    .find(([, y]) => y.vocab === y.answer && (wordBank().words[y.answer]?.length ?? 0) > 2 && wordBank().words[y.answer].includes(y.clue))!;
  const had = [{ puzzleId: p.id, result: { how: { [w.vocab!]: 'cold' } } } as unknown as PuzzleCompletion];
  const entry = orderFor([word(w.answer)], had).entries.find((e) => e.word === w.answer)!;
  assert.deepEqual(entry.clues.filter((c) => c.seen).map((c) => c.text), [w.clue]);
  assert.ok(entry.clues.some((c) => !c.seen));
});

test('every clue in the bank is for a word that needs nothing said of it, or is taught', () => {
  const { words, names, layouts, eights, wide } = wordBank();
  assert.ok(Object.keys(words).length > 4000 && layouts.length > 30);
  for (const l of layouts) assert.ok(runs(l, 9).every((r) => r.length >= 3 && r.length <= 7));
  for (const l of eights) assert.ok(l.length === 81 && runs(l, 9).filter((r) => r.length === 8).length >= 2);
  for (const [n, list] of Object.entries(wide)) for (const l of list) assert.ok(l.length === 5 * Number(n) && runs(l, Number(n)).filter((r) => r.length > 6).length === 1);
  assert.deepEqual(Object.keys(wide).map(Number), [9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.ok(names.every((n) => words[n]));
  for (const [w, row] of Object.entries(words)) {
    assert.ok(row.length % 2 === 0 && row.length <= 6, w);
    assert.ok(w.length <= (aboutWord(w).definition ? 17 : 9), w);
    assert.ok(!new RegExp(`\\b${w}\\b`, 'i').test(String(row[0])), `${w}: ${row[0]}`);
    if (aboutWord(w).definition === undefined) assert.ok(Number(row[1]) >= 60, `${w} is too vague for an everyday word`);
  }
});

test('meeting a word in one is remembered, so knowing it soon after proves less', () => {
  const at = (days: number) => new Date(Date.now() - days * DAY).toISOString();
  assert.equal(metLately(at(3)), true);
  assert.equal(metLately(at(40)), false);
  assert.equal(metLately(undefined), false);
  assert.deepEqual((['sight', 'cold', 'partly', 'revealed'] as const).map(lessSure), ['cold', 'partly', 'partly', 'revealed']);
  const p = (met?: Record<string, string>) => ({ profile: { username: 'P' }, onboarded: false, collectedWords: [], completions: [], bank: [], reviewLog: {}, packs: 0, drawn: [], ...(met && { met }) }) as unknown as Progress;
  const [a, b] = [p({ ARID: at(5), CANTO: at(1) }), p({ ARID: at(2) })];
  const m = mergeProgress(a, b);
  assert.deepEqual(m.met, { ARID: b.met!.ARID, CANTO: a.met!.CANTO });
  assert.deepEqual(mergeProgress(b, a), m);
  assert.ok(!('met' in mergeProgress(p({}), p())), 'nothing to keep is nothing new to save');
});

test('stopping once their own words are in leaves how those were solved alone', () => {
  const { id } = make(some(9, 24).map((w) => word(w)), 9);
  const p = getPuzzle(id);
  const play = gameReducer(p);
  let s = initialGame(p, null);
  for (const w of p.words.filter((x) => x.isSATVocab)) {
    s = play(s, { type: 'select', word: w });
    for (const c of wordCells(w)) {
      s = play(s, { type: 'tap', pos: c });
      if (s.cursor.direction !== w.direction) s = play(s, { type: 'turn' });
      s = play(s, { type: 'type', letter: p.solution[c.row][c.col] });
    }
  }
  const before = p.words.filter((x) => x.isSATVocab).map((w) => howSolved(w, s.evidence));
  assert.ok(!s.solved);
  const typed = Object.keys(s.letters);
  const end = play(s, { type: 'finish' });
  assert.ok(end.solved && end.hints === 0);
  assert.deepEqual(p.words.filter((x) => x.isSATVocab).map((w) => howSolved(w, end.evidence)), before);
  assert.ok(typed.every((k) => !end.revealed.includes(k)), 'only what they had not filled in is given');
  assert.equal(end.revealed.length + typed.length, p.solution.flat().filter((ch) => ch !== '#').length);
  assert.ok(end.letters[keyOf(wordCells(p.words[0])[0])]);
});

test('a word they knew all along is asked, dealt and built with less than one learned here', () => {
  const long = new Date(Date.now() - 22 * DAY).toISOString();
  const [a, b] = some(11, 2);
  const mastered = (w: string, o: Partial<CollectedWord> = {}) => word(w, { mastery: 'mastered', missed: true, doubt: null, reviewCount: 3, collectedAt: long, lastReviewAt: long, ...o });
  const knew = { knew: { yes: true, at: long } };
  const [here, before] = [mastered(a), mastered(a, knew)];
  // The same word both ways, so that only what they said can make the difference.
  assert.ok(Number(fading(here)) >= Number(fading(before)));
  const days = (w: CollectedWord) => Array.from({ length: 400 }, (_, d) => d).find((d) => fading(w, Date.parse(long) + d * DAY))!;
  assert.ok(days(before) >= 2 * days(here), `${days(here)} days, then ${days(before)}`);
  const cards = (first: CollectedWord, other: CollectedWord) => Array.from({ length: 40 }, () => pickRefresh([first, other], 1)[0]?.word);
  const [x, y] = [mastered(a, { lastReviewAt: new Date(Date.now() - 2 * DAY).toISOString() }), mastered(b, { lastReviewAt: new Date(Date.now() - 2 * DAY).toISOString(), ...knew })];
  assert.ok(cards(x, y).every((w) => w === a), 'as a card, only after the others');
  const solves = [{ puzzleId: 'starter-1', completedAt: new Date().toISOString(), result: { how: { [a]: 'struggled', [b]: 'struggled' } } } as unknown as PuzzleCompletion];
  const pull = (w: string) => orderFor([x, y], solves).entries.find((e) => e.word === w)?.pull;
  assert.ok(pull(a)! > 1 && pull(b) === 0);
  const order = orderFor([word(b, knew), word(a)], []);
  assert.deepEqual(order.targets, [a, b], 'and a puzzle is built from the others first');
  // Missed after all, it is a word to practise like any other.
  assert.equal(saysKnew(before), true);
  assert.equal(saysKnew(applyStudy(before, false)), false);
});

test('another word that means it as well is no wrong answer in a puzzle of their own', () => {
  const about = aboutWord('EUPHORIC');
  assert.ok(about.fair?.includes('ECSTATIC'));
  // Every starred word in a built puzzle brings its own.
  const order = orderFor(satDefinitions().map(([w]) => w).filter((w) => w.length <= 6 && w.length > 3 && wordBank().words[w]).slice(0, 40).map((w) => word(w)), []);
  const work = build({ ...order, need: 4 }, seeded(3));
  let got = work.next();
  for (let i = 0; !got.done && i < 60_000; i++) got = work.next();
  const p = getPuzzle(builtId((got as { value: Filled }).value, new Map(order.entries.map((e) => [e.word, e.role])), 1));
  for (const w of p.words) if (w.isSATVocab) assert.deepEqual(w.fair, aboutWord(w.vocab!).fair, w.answer);
});
