import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeProgress, type Progress } from '@/account/progress';
import { builtId, isBuilt, readBuilt, wordBank } from '@/data/built';
import { aboutWord, getPuzzle, openableId, satDefinitions, wordLevel } from '@/data/puzzles';
import { applyRecall, checksFor, lessSure, metLately, pickRefresh, saysKnew } from '@/data/retention';
import { build, related, runs, type Filled } from '@/game/build';
import { keyOf, vocabTag, wordCells } from '@/game/logic';
import { gameReducer, initialGame } from '@/game/useGame';
import { howSolved } from '@/game/evidence';
import { LEAST, orderFor, standing, TO_UNLOCK } from '@/game/yours';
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
function make(words: CollectedWord[], seed: number, need = LEAST) {
  const order = orderFor(words, []);
  const work = build({ ...order, need }, seeded(seed));
  let r = work.next();
  for (let i = 0; !r.done && i < 60_000; i++) r = work.next();
  assert.ok(r.done, 'built in reasonable time');
  const filled = r.value as Filled;
  return { order, filled, id: builtId(filled, new Map(order.entries.map((e) => [e.word, e.role])), seed) };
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

test('it takes enough words, and ones they have slept on', () => {
  const words = some(5, TO_UNLOCK).map((w) => word(w));
  assert.deepEqual(standing(words, []), { learning: TO_UNLOCK, rested: TO_UNLOCK, open: true, can: true });
  assert.equal(standing(words.slice(1), []).open, false);
  const solved = [{ puzzleId: 'built-1-x-0' } as PuzzleCompletion];
  assert.equal(standing(words.slice(8), solved).can, true, 'once open, getting better does not close it');
  const today = words.map((w) => ({ ...w, seenAt: new Date().toISOString() }));
  assert.deepEqual(standing(today, solved), { learning: TO_UNLOCK, rested: 0, open: true, can: false });
  const order = orderFor([...words, word(some(6, 60).find((w) => !words.some((x) => x.word === w))!, { seenAt: new Date().toISOString() })], []);
  assert.equal(order.targets.length, TO_UNLOCK);
  assert.ok(!order.entries.some((e) => e.role === 'mine' && !order.targets.includes(e.word)), 'nor is one seen today used as fill');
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
  const { words, names, layouts } = wordBank();
  assert.ok(Object.keys(words).length > 4000 && layouts.length > 30);
  for (const l of layouts) assert.ok(runs(l, 9).every((r) => r.length >= 3 && r.length <= 7));
  assert.ok(names.every((n) => words[n]));
  for (const [w, row] of Object.entries(words)) {
    assert.ok(row.length % 2 === 0 && row.length <= 6, w);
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
  assert.ok(checksFor([here]).size >= checksFor([before]).size);
  const days = (w: CollectedWord) => Array.from({ length: 400 }, (_, d) => d).find((d) => checksFor([w], Date.parse(long) + d * DAY).size > 0)!;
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
  assert.equal(saysKnew(applyRecall(before, false)), false);
});
