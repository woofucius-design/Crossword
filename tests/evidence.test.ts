import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unpackDaily, type PackedCorpus } from '@/data/corpus';
import { fading, QUIZ_WAIT, quizNext, quizReady, masterReady, sleptAt, applyKnown, applySolve, applyStudy, headStart, knownRelative, startsAt, studyReason, canRefresh, sentenceKnown, pickRefresh, retentionNow, masterLater, nextStep, stage, pickCards, pickQuiz, toMaster, reviewOrder, STARTS_AT, applyReview } from '@/data/retention';
import { misspelledAs, mostlyTheirs, howSolved, lettersGiven, lookAt, noEvidence, noteTyped } from '@/game/evidence';
import type { Letters } from '@/game/logic';
import { bestWords } from '@/game/bestWord';
import { fmtWait } from '@/data/dates';
import { stickingPoint, teasers } from '@/game/teasers';
import { rarityOf } from '@/data/rarity';
import { sortsBefore, sortWords, type WordSort } from '@/data/wordSort';
import { dailiesOnTheDay } from '@/data/streak';
import { firstTime, learnedWords, metWhen, rememberedWords } from '@/game/remembered';
import { gameReducer, initialGame, type GameAction, type GameState } from '@/game/useGame';
import type { CollectedWord, Evidence, Puzzle, PuzzleCompletion, PuzzleWord, SavedGame, Solve } from '@/types/models';

// Fully crossed 3x3:  B A T / A R E / D E N
const corpus: PackedCorpus = {
  anchor: '2026-10-01',
  clues: { BAT: 'a', ARE: 'b', DEN: 'c', BAD: 'd', TEN: 'e' },
  sat: {},
  puzzles: [{ g: 'BATAREDEN', f: [] }],
  starters: [],
  bonus: [],
};
const p = unpackDaily(corpus, 0);
const run = gameReducer(p);
const play = (s: GameState, ...as: GameAction[]) => as.reduce(run, s);
const word = (id: string) => p.words.find((w) => w.id === id)!;
const go = (id: string): GameAction => ({ type: 'select', word: word(id) });
const type = (t: string): GameAction[] => [...t].map((letter) => ({ type: 'type', letter }) as const);
const look: GameAction = { type: 'look' };
const fresh = () => initialGame(p, null);
const how = (s: GameState) => (id: string) => howSolved(word(id), s.evidence);
const [A1, A2, A3] = p.words.filter((w) => w.direction === 'across').map((w) => w.id);
const [D1] = p.words.filter((w) => w.direction === 'down').map((w) => w.id);

test('recalled straight from the clue is known on sight; its crossings were never asked', () => {
  const s = play(fresh(), ...type('BAT'), ...type('ARE'), ...type('DEN'));
  assert.equal(s.solved, true);
  assert.deepEqual([A1, A2, A3].map(how(s)), ['sight', 'sight', 'sight']);
  assert.equal(how(s)(D1), 'crossings');
});

test('letters already in place lower the reading', () => {
  // One of three from a crossing, then two of three.
  const downs = p.words.filter((w) => w.direction === 'down');
  let s = play(fresh(), go(downs[1].id), ...type('ARE'), go(A1), ...type('BT'));
  assert.equal(how(s)(A1), 'sight', 'one letter showing still counts');
  s = play(fresh(), go(D1), ...type('BAD'), go(A1), ...type('AT'));
  assert.equal(how(s)(A1), 'sight', 'even the first: they typed the rest of a word they knew');
  s = play(fresh(), go(p.words.filter((w) => w.direction === 'down')[0].id), ...type('BAD'));
  s = play(s, go(downs[1].id), ...type('ARE'), go(A1), ...type('T'));
  assert.equal(how(s)(A1), 'helped');
});

test('coming back to a clue again and again lowers it too', () => {
  const visits = (n: number) => {
    let s = fresh();
    for (let i = 1; i < n; i++) s = play(s, go(A1), look, go(A2), look);
    return how(play(s, go(A1), look, ...type('BAT')))(A1);
  };
  assert.deepEqual([1, 2, 3, 4, 9].map(visits), ['sight', 'sight', 'cold', 'partly', 'struggled']);
});

test('staying on a clue, or passing through others, is one look', () => {
  const s = play(fresh(), look, look, go(A2), go(A3), go(A1), look, ...type('BAT'));
  assert.equal(s.evidence.looks[A1], 1);
  assert.equal(s.evidence.looks[A3], undefined);
  assert.equal(how(s)(A1), 'sight');
});

test('a wrong answer costs a step, a slip fixed on the way does not', () => {
  const at = (col: number): GameAction => ({ type: 'tap', pos: { row: 0, col } });
  const wrong = play(fresh(), ...type('BAG'), at(2), ...type('T'));
  assert.equal(how(wrong)(A1), 'partly');
  const slip = play(fresh(), ...type('X'), { type: 'move', dRow: 0, dCol: -1 }, ...type('BAT'));
  assert.equal(slip.letters['0,0'], 'B');
  assert.equal(how(slip)(A1), 'sight');
});

test('a mistake belongs to the clue it was typed under', () => {
  // The down answer is wrong in its first letter; the across word inherits it.
  const s = play(fresh(), go(D1), ...type('XAD'), go(A1), ...type('AT'));
  assert.deepEqual(s.evidence.missed, [D1]);
});

test('asking for a word, or for a letter of it, is not knowing it', () => {
  const all = play(fresh(), { type: 'reveal', scope: 'word' });
  assert.equal(how(all)(A1), 'revealed');
  assert.equal(how(all)(D1), 'crossings');
  const one = play(fresh(), { type: 'reveal', scope: 'letter' }, ...type('AT'));
  assert.equal(how(one)(A1), 'revealed');
});

test('retyping letters the crossings supplied earns nothing', () => {
  const cols = p.words.filter((w) => w.direction === 'down').map((w) => w.id);
  let s = play(fresh(), go(cols[0]), ...type('BAD'), go(cols[1]), ...type('ARE'), go(cols[2]), ...type('TE'));
  s = play(s, { type: 'tap', pos: { row: 0, col: 0 } });
  if (s.cursor.direction === 'down') s = play(s, { type: 'turn' });
  s = play(s, ...type('B'));
  assert.equal(how(s)(A1), 'crossings');
});

test('evidence survives leaving, and older saves still open', () => {
  const s = play(fresh(), look, go(A2), look, go(A1), look, go(A2), look);
  const saved = {
    letters: s.letters, seconds: 1, hints: 0, revealed: [], known: [], assisted: false, offBy: null,
    fresh: [], evidence: JSON.parse(JSON.stringify(s.evidence)),
  } as SavedGame;
  assert.equal(how(play(initialGame(p, saved), go(A1), look, ...type('BAT')))(A1), 'cold');
  const { evidence: _, ...old } = saved;
  assert.equal(how(play(initialGame(p, old), ...type('BAT')))(A1), 'sight');
});

test('how many letters may be showing, on a longer word', () => {
  const w = { id: '1A', answer: 'LENIENT', row: 0, col: 0, length: 7, direction: 'across' } as PuzzleWord;
  const after = (showing: number, o: Partial<Evidence> = {}, aided = false) =>
    howSolved(w, {
      via: Object.fromEntries(Array.from({ length: 7 - showing }, (_, i) => [`0,${i}`, 'across' as const])),
      looks: { '1A': 1 }, missed: [], helped: [], ...o,
    }, aided);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7].map((n) => after(n)),
    ['sight', 'sight', 'sight', 'sight', 'cold', 'helped', 'helped'], 'one look is no struggle');
  // The same number of letters, with the first among them, which gives away more.
  const start = (showing: number) =>
    howSolved(w, {
      via: Object.fromEntries(Array.from({ length: 7 - showing }, (_, i) => [`0,${showing + i}`, 'across' as const])),
      looks: { '1A': 1 }, missed: [], helped: [],
    });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(start), ['sight', 'sight', 'sight', 'sight', 'cold', 'helped']);
  // Two of five letters showing, and they type the other three: a word they know.
  const five = { ...w, answer: 'POSIT', length: 5 } as PuzzleWord;
  const typed = (cols: number[], o: Partial<Evidence> = {}) =>
    howSolved(five, { via: Object.fromEntries(cols.map((c) => [`0,${c}`, 'across' as const])), looks: { '1A': 1 }, missed: [], helped: [], ...o });
  assert.equal(typed([2, 3, 4]), 'sight');
  assert.equal(typed([3, 4]), 'cold', 'two could be a guess');
  assert.equal(typed([2, 3, 4], { missed: ['1A'] }), 'partly', 'and so could a second try');
  // Typed as an answer, then changed and put back by a crossing: still theirs.
  assert.equal(howSolved(w, { via: {}, looks: { '1A': 1 }, got: { '1A': [7, 1, true] }, missed: [], helped: [] }), 'sight');
  assert.equal(after(5, { looks: { '1A': 2 } }), 'struggled', 'coming back is');
  assert.equal(after(5, { missed: ['1A'] }), 'struggled', 'and so is a wrong answer');
  assert.equal(after(5, { looks: { '1A': 2 }, early: ['1A'] }), 'helped', 'but the first try is free');
  assert.equal(after(7, { looks: {} }), 'crossings', 'its clue was never read');
  assert.equal(after(0, { missed: ['1A'] }), 'partly');
  assert.equal(after(0, { looks: { '1A': 2 } }), 'cold');
  assert.equal(after(0, { helped: ['1A'] }), 'revealed');
  assert.equal(after(0, {}, true), 'cold', 'confirming words as they go in allows guessing');
});

// ── What that does to the collection ───────────────────────────
const T0 = Date.parse('2026-10-01T12:00:00Z');
const DAY = 86_400_000;
const collected = (w: string, h: Solve): CollectedWord => ({
  id: w, userId: 'l', word: w, definition: 'd', ...STARTS_AT[h], reviewCount: 0,
  collectedAt: new Date(T0).toISOString(), lastReviewAt: null, puzzleId: 'x',
});

test('a cold solve starts strong, and a quiz the same day cannot master it', () => {
  const w = collected('A', 'cold');
  assert.equal(w.mastery, 'strong');
  assert.equal(applyReview(w, true, T0 + 60_000).mastery, 'strong');
  assert.equal(applySolve(w, 'cold', T0 + 12 * DAY).mastery, 'mastered');
});

test('however quick, a quiz straight after the puzzle cannot master a word', () => {
  assert.equal(applyReview(collected('A', 'cold'), true, T0 + 60_000, 'quick').mastery, 'strong');
});

test('known on sight is mastered at once, whether new or met before', () => {
  assert.equal(collected('A', 'sight').mastery, 'mastered');
  assert.equal(applySolve(collected('A', 'struggled'), 'sight', T0 + DAY).mastery, 'mastered');
});

test('mastery takes recalling the word: no choice and no card can give it', () => {
  const strong = collected('A', 'cold');
  for (const speed of ['quick', 'steady'] as const) {
    assert.equal(applyReview(strong, true, T0 + 3 * DAY, speed).mastery, 'strong');
  }
  for (const h of ['crossings', 'struggled', 'partly', 'cold'] as const) {
    assert.equal(applyStudy(collected('A', h), true, T0 + 3 * DAY).mastery, collected('A', h).mastery, h);
  }
  assert.equal(applySolve(strong, 'cold', T0 + DAY).mastery, 'mastered');
  assert.equal(applySolve(strong, 'cold', T0 + DAY).mastery, 'mastered', 'or cold in a puzzle');
  assert.equal(applySolve(strong, 'partly', T0 + DAY).mastery, 'strong', 'but not half given');
});

test('a word they say they knew is mastered there and then', () => {
  const w = applyKnown({ ...collected('A', 'struggled'), missed: true, doubt: 'missed' }, T0 + DAY);
  assert.deepEqual([w.mastery, w.missed, w.doubt], ['mastered', false, null]);
  const words = [collected('B', 'cold'), { ...collected('C', 'cold'), seenAt: new Date(T0 + DAY).toISOString() }, collected('D', 'partly')];
  assert.deepEqual([toMaster(words, T0 + DAY + 60_000), masterLater(words, T0 + DAY + 60_000)], [1, 1]);
});

test('a card the player did not know comes up sooner, and rests like any other', () => {
  const w = applyStudy({ ...collected('A', 'sight') }, false, T0 + DAY);
  assert.deepEqual([w.mastery, w.missed, w.retention < 70], ['strong', true, true]);
  assert.equal(masterReady(w, T0 + DAY + 10 * 60_000), false);
  assert.equal(applyStudy(collected('B', 'cold'), false, T0 + DAY).mastery, 'strong', 'no other level moves');
});

test('no quiz masters a word, at any level and however quick', () => {
  for (const h of ['crossings', 'struggled', 'partly', 'cold'] as const) {
    let w = collected('A', h);
    for (let day = 1; day <= 12; day++) w = applyReview(w, true, T0 + day * DAY, 'quick');
    assert.equal(w.mastery, 'strong', h);
  }
});

test('a strong word is for a puzzle, however long, and never for a quiz', () => {
  for (const name of ['TERSE', 'RELINQUISH', 'DISPROPORTIONATE']) {
    const w = collected(name, 'cold');
    assert.deepEqual([quizReady(w, T0 + DAY), masterReady(w, T0 + DAY)], [false, true]);
    assert.equal(quizNext([w], T0 + 60 * MIN), undefined, 'so there is no quiz to wait for');
    assert.equal(applySolve(w, 'cold', T0 + DAY).mastery, 'mastered');
    assert.match(nextStep(w, T0 + DAY), /^Next: get it in a puzzle.*Ready now\.$/);
  }
});

test('a quiz is always a mix, with a blank before a meaning', () => {
  const many = (h: Solve, n: number) => Array.from({ length: n }, (_, i) => collected(`${h}${i}`, h));
  const kinds = (words: CollectedWord[]) => pickQuiz(words).map((w) => 'MS'[stage(w)]).join('');
  const lots = [...many('struggled', 40), ...many('partly', 9)];
  assert.equal(kinds([...many('struggled', 40), ...many('partly', 1)]), 'SMMMMM');
  assert.equal(kinds(lots), 'SMSMSM', 'the others take the turns left over');
  assert.equal(new Set(pickQuiz(lots).map((w) => w.word)).size, 6, 'no word twice');
});

test('review starts with what gave trouble and leaves known words for later', () => {
  const words = [collected('KNEW', 'cold'), collected('NEAR', 'partly'), collected('HARD', 'struggled'),
    collected('CROSS', 'crossings'), collected('ASKED', 'revealed')];
  assert.deepEqual(reviewOrder(words).map((w) => w.word), ['ASKED', 'HARD', 'CROSS', 'NEAR', 'KNEW']);
});

test('meeting an old word again counts, in proportion to what it shows', () => {
  const now = T0 + 3 * DAY;
  const old: CollectedWord = { ...collected('A', 'struggled'), reviewCount: 1, lastReviewAt: new Date(T0).toISOString() };
  assert.equal(applySolve(old, 'cold', now).mastery, 'strong');
  assert.equal(applySolve(old, 'partly', now).mastery, 'familiar');
  assert.deepEqual(applySolve(old, 'struggled', now), { ...old, doubt: 'struggled' });
  assert.equal(applySolve(old, 'crossings', now), old);
  assert.equal(applySolve({ ...old, mastery: 'strong' }, 'revealed', now).mastery, 'familiar');
  assert.equal(applySolve({ ...old, mastery: 'mastered' }, 'partly', now).mastery, 'mastered', 'never lowered by a good solve');
});

// ── The word to be proud of ────────────────────────────────────
/** Words side by side with nothing crossing them, each solved as told. */
function solved(...list: [answer: string, level: number, given: number, looks?: number][]) {
  const e: Evidence = { via: {}, looks: {}, missed: [], helped: [] };
  const words = list.map(([answer, level, given, looks = 1], row) => {
    const id = `${row + 1}A`;
    // The last letters, since the first would be worth more.
    [...answer].forEach((_, col) => (e.via[`${row},${col}`] = col >= answer.length - given ? 'down' : 'across'));
    e.looks[id] = looks;
    return {
      id, number: row + 1, direction: 'across', row, col: 0, length: answer.length,
      answer, clue: 'c', level, isSATVocab: true, vocab: answer,
    } as PuzzleWord;
  });
  return { words, e };
}
const proud = (...list: Parameters<typeof solved>) => {
  const { words, e } = solved(...list);
  return bestWords(words, e, false).map((b) => b.word);
};

test('a hard word beats an easy one, however long', () => {
  assert.deepEqual(proud(['BASKETBALL', 1, 0], ['PREHENSILE', 4, 0], ['ENIGMA', 3, 0]), ['PREHENSILE', 'ENIGMA']);
  assert.deepEqual(proud(['INTERPRETERS', 2, 0], ['UNDERSTANDING', 1, 0]), [], 'no feat, just long');
  assert.deepEqual(proud(['ENIGMA', 3, 0], ['TIRADE', 4, 0], ['ODIUM', 5, 0]), ['ODIUM', 'TIRADE', 'ENIGMA']);
});

test('length and help settle words that are equally hard', () => {
  assert.deepEqual(proud(['FETID', 4, 0], ['MUNIFICENT', 4, 0]), ['MUNIFICENT', 'FETID']);
  assert.deepEqual(proud(['MUNIFICENT', 4, 3], ['CLANDESTIN', 4, 1])[0], 'CLANDESTIN');
});

test('short, struggled or aided words are nothing to announce', () => {
  assert.deepEqual(proud(['IRE', 3, 0]), []);
  assert.deepEqual(proud(['ERG', 5, 0], ['VENAL', 4, 0]), ['VENAL']);
  assert.deepEqual(proud(['PREHENSILE', 4, 6], ['CAPITULATE', 4, 0, 5]), []);
  const { words, e } = solved(['PREHENSILE', 4, 0]);
  assert.deepEqual(bestWords(words, e, true), []);
  assert.equal(bestWords(words, e, false)[0].given, 0);
  assert.equal(bestWords(words, { ...e, helped: ['1A'] }, false).length, 0, 'revealed');
});

// ── Words that come back ───────────────────────────────────────
test('recalling a word met today is not mastery until tomorrow', () => {
  const met = collected('DEIST', 'crossings');
  const later = T0 + 5 * 3_600_000;
  assert.equal(applySolve(met, 'sight', later).mastery, 'strong');
  assert.equal(applySolve({ ...met, seenAt: new Date(T0 + 3 * DAY).toISOString() }, 'sight', T0 + 3 * DAY).mastery, 'strong', 'seen again today');
  assert.equal(applySolve(met, 'sight', T0 + DAY).mastery, 'mastered');
  assert.equal(applySolve(collected('A', 'sight'), 'sight', later).mastery, 'mastered', 'never taken away');
});

test('only words that were news here, and are now known, are said to come back', () => {
  const { words, e } = solved(['DEIST', 5, 0], ['ODIUM', 4, 0], ['VENAL', 4, 0], ['TACIT', 4, 0, 5], ['ARDOR', 3, 0]);
  const before = new Map([
    ['DEIST', collected('DEIST', 'crossings')],
    ['ODIUM', { ...collected('ODIUM', 'struggled'), collectedAt: new Date(T0 - 3 * DAY).toISOString() }],
    ['VENAL', collected('VENAL', 'cold')],
    ['TACIT', collected('TACIT', 'struggled')],
  ]);
  const now = T0 + 3_600_000;
  const back = rememberedWords(words, e, false, before, 'expert-7', now);
  assert.deepEqual(back, [
    { word: 'ODIUM', days: 3, today: false, sight: true },
  ], 'not DEIST, which only its crossings filled in, however rare');
  assert.deepEqual(rememberedWords(words, e, true, before, 'expert-7', now), [], 'not when words were confirmed');
  assert.deepEqual(rememberedWords(words, e, false, before, 'x', now), [], 'nor for the puzzle it came from');
  assert.equal(metWhen(1), 'You met it yesterday.');

  // RUE was filled in by its crossings once. The player had known it for years.
  const rue = solved(['RUE', 3, 0], ['PREDICT', 2, 0]);
  const once = (o: Partial<CollectedWord>) =>
    new Map(['RUE', 'PREDICT'].map((w) => [w, { ...collected(w, 'crossings'), ...o }]));
  const said = (o: Partial<CollectedWord>) =>
    rememberedWords(rue.words, rue.e, false, once(o), 'starter-2', now).map((r) => r.word);
  assert.deepEqual(said({}), [], 'never asked is not the same as not known');
  assert.deepEqual(said({ mastery: 'learning' }), [], 'nor is taking a few looks');
  assert.deepEqual(said({ missed: true }), ['RUE', 'PREDICT'], 'missing it is');
  assert.equal(applyReview(collected('RUE', 'partly'), false, now).missed, true);
});

test('a hard word that took work, was studied or missed, and now comes cold is said to be learned here', () => {
  const now = T0 + 3 * DAY;
  // SEAR is uncommon, ODIUM rare, ABBEY common.
  const { words, e } = solved(['SEAR', 4, 0], ['ODIUM', 4, 0], ['ABBEY', 5, 0]);
  const met = (w: string, h: Solve, o: Partial<CollectedWord> = {}) => ({ ...collected(w, h), puzzleId: 'x', ...o });
  const solve = (how: Record<string, Solve>, remembered: { word: string }[] = []) =>
    ({ puzzleId: 'x', completedAt: new Date(T0).toISOString(), result: { how, fresh: [], waits: [], best: [], remembered } }) as unknown as PuzzleCompletion;
  const said = (had: CollectedWord[], how: Record<string, Solve>, told: { word: string }[] = []) =>
    rememberedWords(words, e, false, new Map(had.map((w) => [w.word, w])), 'y', now, [solve(how, told)]);
  const names = (...a: Parameters<typeof said>) => said(...a).map((r) => r.word);

  const [sear] = said([met('SEAR', 'struggled', { mastery: 'mastered', missed: true, reviewCount: 2 })], { SEAR: 'struggled' });
  assert.equal(sear.learned, true);
  assert.deepEqual([sear.first, sear.days, sear.practiced, sear.held, firstTime(sear)], ['struggled', 3, 2, true, 'It gave you trouble'], 'a quiz mastering it in between is to its credit');
  assert.deepEqual(names([met('SEAR', 'struggled', { missed: true }), met('ODIUM', 'revealed')], { SEAR: 'struggled', ODIUM: 'revealed' }), ['ODIUM', 'SEAR'], 'the rarest first');
  assert.deepEqual(names([met('SEAR', 'partly'), met('ODIUM', 'helped')], { SEAR: 'partly', ODIUM: 'helped' }), [], 'a few tries or letters prove nothing');
  assert.deepEqual(names([met('ABBEY', 'struggled')], { ABBEY: 'struggled' }), [], 'nothing to boast of in a common one');
  assert.deepEqual(names([met('SEAR', 'cold')], { SEAR: 'cold' }), [], 'known from the start');
  assert.deepEqual(names([met('SEAR', 'cold', { missed: true })], { SEAR: 'cold' }), [], 'even if it slipped once in a quiz');
  assert.deepEqual(names([met('SEAR', 'struggled', { mastery: 'strong' })], { SEAR: 'struggled' }), [], 'and a struggle may only have been a hard clue');
  assert.deepEqual(names([met('SEAR', 'crossings')], { SEAR: 'crossings' }), [], 'filled in by crossings, they may have known it for years');
  assert.deepEqual(names([met('SEAR', 'crossings', { mastery: 'strong', reviewCount: 2 })], { SEAR: 'crossings' }), [], 'and still may, whatever they did since');
  assert.deepEqual(names([met('SEAR', 'struggled', { missed: true })], { SEAR: 'struggled' }, [{ word: 'SEAR' }]), [], 'and it is said once');

  // ADO, as a tester met it: filled in once, then had at a glance in three puzzles.
  const ado = solved(['ADO', 3, 0], ['TIRADE', 6, 0]);
  const later = (how: Record<string, Solve>) => ({ ...solve(how), puzzleId: 'z', completedAt: new Date(T0 + DAY).toISOString() });
  const told = (h: Solve, o: Partial<CollectedWord> = {}, since: Record<string, Solve> = {}) =>
    rememberedWords(ado.words, ado.e, false, new Map(['ADO', 'TIRADE'].map((w) => [w, met(w, h, o)])), 'y', now,
      [solve({ ADO: h, TIRADE: h }), later(since)]).map((r) => r.word);
  assert.deepEqual(told('crossings', { mastery: 'mastered', reviewCount: 3 }, { ADO: 'sight', TIRADE: 'sight' }), []);
  assert.deepEqual(told('struggled'), [], 'nor is needing a while once');
  assert.deepEqual(told('struggled', {}, { ADO: 'struggled', TIRADE: 'struggled' }).sort(), ['ADO', 'TIRADE'], 'twice, any word is');
  assert.deepEqual(told('struggled', { missed: true }).sort(), ['ADO', 'TIRADE'], 'or missed in a quiz');

  // The list they show people takes proof. Struggling once is none.
  const how: Record<string, Solve> = { SEAR: 'struggled', ODIUM: 'struggled', ABBEY: 'revealed', RUE: 'sight', TIRADE: 'cold' };
  const m = (w: string, o: Partial<CollectedWord> = {}) => met(w, how[w], { mastery: 'mastered', missed: false, ...o });
  const list = (all: CollectedWord[], more: PuzzleCompletion[] = []) => learnedWords(all, [solve(how), ...more]).map((w) => w.word).sort().join();
  assert.equal(list([m('SEAR'), m('ODIUM', { missed: true }), m('ABBEY'), m('RUE'), m('TIRADE', { missed: true })]), 'ABBEY,ODIUM');
  assert.equal(list([m('SEAR')], [later({ SEAR: 'struggled' })]), 'SEAR', 'twice is');
  assert.equal(list([m('SEAR')], [later({ SEAR: 'sight' })]), '', 'and mastering it on sight says it was known');
  assert.equal(list([met('ODIUM', 'struggled', { missed: true })]), '', 'only once it is mastered');
  const says = (yes: boolean | null) => m('ODIUM', { missed: true, knew: { yes, at: new Date(now).toISOString() } });
  assert.deepEqual([list([says(true)]), list([says(null)])], ['', 'ODIUM'], 'what they say settles it, until they take it back');
});

test('trouble with a rare word, mastered on a later day, is one learned here', () => {
  const w = (name: string, o: Partial<CollectedWord> = {}): CollectedWord => ({
    ...collected(name, 'struggled'), mastery: 'mastered', missed: false, puzzleId: 'x',
    collectedAt: new Date(T0).toISOString(), lastReviewAt: new Date(T0 + 3 * DAY).toISOString(), ...o,
  });
  const how = (h: Solve) => [{ puzzleId: 'x', completedAt: new Date(T0 + 1000).toISOString(), result: { how: { VENAL: h, ABRUPT: h, LUCID: h }, fresh: [], waits: [], best: [], remembered: [] } }] as unknown as PuzzleCompletion[];
  const n = (x: CollectedWord, h: Solve = 'struggled') => learnedWords([x], how(h)).length;
  assert.equal(n(w('VENAL')), 1);
  assert.deepEqual([n(w('ABRUPT')), n(w('LUCID'))], [0, 0], 'any other takes more proof');
  assert.equal(n(w('LUCID', { missed: true })), 1, 'such as a miss in a quiz');
  // ACCEDE: a few tries, then a struggle in another puzzle, then mastered.
  const twice = (x: Solve, y: Solve) => learnedWords([w('LUCID')], [...how(x), { ...how(y)[0], puzzleId: 'y', completedAt: new Date(T0 + DAY).toISOString() }]).length;
  assert.deepEqual([twice('partly', 'struggled'), twice('struggled', 'partly'), twice('partly', 'partly'), twice('sight', 'struggled')], [1, 1, 0, 0]);
  assert.equal(n(w('VENAL', { lastReviewAt: new Date(T0 + 2000).toISOString() })), 0, 'nor the same day');
  assert.equal(n(w('VENAL', { mastery: 'strong' })), 0, 'nor before it is mastered');
  assert.deepEqual((['sight', 'cold', 'partly', 'crossings'] as Solve[]).map((h) => n(w('VENAL'), h)), [0, 0, 0, 0]);
  const says = (yes: boolean | null) => ({ knew: { yes, at: new Date(T0).toISOString() } });
  assert.equal(n(w('VENAL', says(true))), 0, 'what they say goes');
  assert.equal(n(w('ABRUPT', says(false)), 'sight'), 1, 'both ways, whatever we saw');
  assert.equal(n(w('ABRUPT', says(null)), 'sight'), 0, 'until they take it back');
  assert.equal(n(w('ABRUPT', { ...says(false), mastery: 'strong' })), 0, 'and only while it is mastered');
});

// ── Sorting the collection ─────────────────────────────────────
test('best known first starts with those learned here, and least known ends with them', () => {
  const words = [collected('LUCID', 'sight'), collected('ARDOR', 'sight'), collected('VENAL', 'cold')];
  const order = (by: WordSort) => sortWords(words, by, [], new Set(['LUCID'])).map((w) => w.word).join(' ');
  assert.equal(order('best'), 'LUCID ARDOR VENAL');
  assert.equal(order('least'), 'VENAL ARDOR LUCID');
});

test('the collection sorts five ways, alphabetically where words tie', () => {
  const at = (w: string, h: Solve, days: number) => ({ ...collected(w, h), collectedAt: new Date(T0 + days * DAY).toISOString() });
  const words = [at('LUCID', 'sight', 0), at('ARDOR', 'cold', 2), at('VENAL', 'crossings', 2), at('COZY', 'crossings', 1)];
  const order = (by: WordSort) => sortWords(words, by).map((w) => w.word).join(' ');
  assert.equal(order('newest'), 'ARDOR VENAL COZY LUCID');
  assert.equal(order('az'), 'ARDOR COZY LUCID VENAL');
  assert.equal(order('least'), 'COZY VENAL ARDOR LUCID');
  assert.equal(order('best'), 'LUCID ARDOR COZY VENAL');
  assert.equal(order('rarest'), 'VENAL ARDOR LUCID COZY');
  assert.deepEqual(['VENAL', 'LUCID', 'ABRUPT', 'NOSUCHWORD'].map(rarityOf), ['Rare', 'Uncommon', 'Common', undefined]);
  assert.equal(words[0].word, 'LUCID', 'the list itself is left alone');
});

// ── Words from beyond the SAT ─────────────────────────────────
test('arcane words are the rarest, and wait behind the SAT ones', () => {
  assert.equal(rarityOf('GESTALT'), 'Arcane');
  const by = (w: CollectedWord[]) => w.map((x) => x.word);
  const words = [collected('GESTALT', 'struggled'), collected('VENAL', 'struggled'), collected('TYRO', 'struggled')];
  assert.equal(by(sortWords(words, 'rarest'))[0], 'GESTALT');
  // To study it if missed or a struggle, but after every other.
  const later = T0 + 2 * DAY;
  assert.equal(by(pickCards(words, 3))[2], 'GESTALT');
  assert.equal(by(pickCards([{ ...words[0], doubt: 'missed' as const }, words[1]], 1))[0], 'VENAL');
});

// ── Untested words ─────────────────────────────────────────────
test('a word its crossings filled in costs nothing: knowing it later the same day is mastery', () => {
  const hour = 3_600_000;
  // RUE, as an advanced player would meet it: filled in, then answered cold.
  const rue = collected('RUE', 'crossings');
  assert.equal(applySolve(rue, 'sight', T0 + hour).mastery, 'mastered');
  assert.equal(applySolve({ ...rue, seenAt: new Date(T0 + hour).toISOString() }, 'sight', T0 + 2 * hour).mastery, 'mastered', 'filled in twice');
  assert.equal(applySolve(rue, 'cold', T0 + hour).mastery, 'strong');
  // Shown not to know it, or a word few people do: learned today, so it waits.
  assert.equal(applySolve({ ...rue, missed: true }, 'sight', T0 + hour).mastery, 'strong');
  assert.equal(applySolve(collected('DEIST', 'crossings'), 'sight', T0 + hour).mastery, 'strong');
  assert.equal(applySolve(collected('RUE', 'struggled'), 'sight', T0 + hour).mastery, 'strong');
});

test('in a quiz an untested word takes the level it shows, and stops being untested', () => {
  const w = collected('RUE', 'crossings');
  const after = (right: boolean, speed?: 'quick' | 'steady' | 'slow') => applyReview(w, right, T0 + 30 * 60_000, speed).mastery;
  assert.deepEqual([after(true, 'quick'), after(true), after(true, 'slow')], ['strong', 'familiar', 'learning']);
  assert.equal(after(false), 'learning', 'now we know');
});

// ── Clues to share ─────────────────────────────────────────────
test('a result shares the clue of the best word and of the one that held you up', () => {
  const { words, e } = solved(['PREHENSILE', 5, 0], ['DEIST', 4, 0], ['VENAL', 4, 0, 6], ['RUE', 2, 3]);
  words.forEach((w) => (w.clue = `clue ${w.id}`));
  const kinds = (picks: { cold?: string; back?: string }) => teasers(words, false, { ...picks, stuck: stickingPoint(words, e) }).map((t) => `${t.kind} ${t.id}`);
  assert.deepEqual(kinds({ cold: '1A' }), ['cold 1A', 'stuck 3A']);
  assert.deepEqual(kinds({ cold: '1A', back: 'DEIST' }), ['cold 1A', 'back 2A'], 'two at most, proudest first');
  assert.deepEqual(kinds({ cold: '2A', back: 'DEIST' }), ['cold 2A', 'stuck 3A'], 'never the same one twice');
  const said = JSON.stringify(teasers(words, false, { cold: '1A' }));
  for (const w of words) assert.ok(!said.includes(w.answer), `gives away ${w.answer}`);
});

test('with nothing to boast of, the hardest SAT word asks for itself', () => {
  const { words } = solved(['RUE', 2, 3], ['VENAL', 4, 5], ['CWM', 5, 3]);
  words[1].clue = 'Open to bribery';
  words[2].clue = 'Welsh valley: Abbr.';
  assert.deepEqual(teasers(words, false, {}), [{ id: '2A', clue: 'Open to bribery', size: '5', kind: 'try' }]);
  words[1].phrase = 'VEN AL';
  words[1].expertClue = 'For sale';
  assert.equal(teasers(words, false, {})[0].size, '5, 2 words');
  assert.deepEqual([teasers(words, true, {})[0].clue, teasers(words, true, {})[0].size], ['For sale', '5'], 'Expert mode keeps its silence');
});

// ── Trying the SAT clues first ─────────────────────────────────
test('trying a clue on an empty word and coming back scores as if it were the first look', () => {
  // Look at 2A with nothing in, leave, get its first letter from a crossing, return.
  const tried = play(fresh(), go(A2), look, go(A1), look, go('1D'), ...type('BA'), go(A2), ...type('RE'));
  assert.deepEqual([tried.evidence.looks[A2], tried.evidence.early?.includes(A2)], [2, true]);
  assert.equal(how(tried)(A2), 'sight');
  // The same, but the letter was already there at the first look: that one counts.
  const late = play(fresh(), go('1D'), ...type('BA'), go(A2), look, go(A1), look, go(A2), ...type('RE'));
  assert.equal(how(late)(A2), 'cold');
  // Only one try is free.
  const twice = play(fresh(), go(A2), look, go(A1), look, go(A2), look, go(A1), look, go(A2), ...type('ARE'));
  assert.equal(how(twice)(A2), 'cold');
  const blank = play(fresh(), go(A2), look, go(A1), look, go(A2), ...type('ARE'));
  assert.equal(how(blank)(A2), 'sight');
});

test('a word its crossings finished was still tested if the player had been working on it', () => {
  const downs: GameAction[] = [go('1D'), ...type('BA'), go('2D'), ...type('AR'), go('3D'), ...type('TE')];
  // Never read, or only glanced at before it had a letter: not asked.
  assert.equal(how(play(fresh(), ...downs))(A2), 'crossings');
  assert.equal(how(play(fresh(), go(A2), look, ...downs))(A2), 'crossings', 'the first try is still free');
  // Read with letters in and left for the crossings to finish: asked, and learning it.
  const stuck = play(fresh(), go('1D'), ...type('BA'), go(A2), look, ...downs.slice(3));
  assert.equal(how(stuck)(A2), 'helped');
  const back = play(fresh(), go('1D'), ...type('BA'), go(A2), look, go(A1), look, go(A2), look, ...downs.slice(3));
  assert.equal(how(back)(A2), 'struggled', 'left it, came back and still did not have it');
});

test('an untested word that then gives trouble is being learned, not untested', () => {
  assert.equal(applySolve(collected('ODIUM', 'crossings'), 'struggled', T0 + DAY).mastery, 'learning');
  assert.equal(applySolve(collected('RUE', 'crossings'), 'struggled', T0 + DAY).mastery, 'familiar', 'not a rare word, so likely known');
  assert.equal(applySolve(collected('RUE', 'crossings'), 'crossings', T0 + DAY).mastery, 'new');
  assert.equal(applySolve(collected('RUE', 'cold'), 'struggled', T0 + DAY).mastery, 'strong', 'nothing is taken away');
});

// ── When a quiz may ask ────────────────────────────────────────
const MIN = 60_000;

test('a word rests after a puzzle and after a quiz, right or wrong', () => {
  const w = collected('A', 'struggled');
  assert.deepEqual([0, QUIZ_WAIT - 1, QUIZ_WAIT].map((m) => quizReady(w, T0 + m * MIN)), [false, false, true]);
  for (const right of [true, false]) {
    const after = applyReview(w, right, T0 + 40 * MIN);
    assert.deepEqual([60, 40 + QUIZ_WAIT].map((m) => quizReady(after, T0 + m * MIN)), [false, true]);
  }
  const met = { ...w, seenAt: new Date(T0 + 40 * MIN).toISOString() };
  assert.equal(quizReady(met, T0 + 60 * MIN), false, 'met again in a puzzle');
  assert.deepEqual(quizNext([w, met], T0 + 60 * MIN), { at: T0 + 70 * MIN, words: 1 });
});

test('every right answer to a ready word counts, up to strong on the day', () => {
  let w = collected('A', 'struggled');
  const levels = [1, 2, 3].map((n) => (w = applyReview(w, true, T0 + n * QUIZ_WAIT * MIN)).mastery);
  assert.deepEqual(levels, ['familiar', 'strong', 'strong']);
  assert.equal(quizReady(w, T0 + 5 * 60 * MIN), false, 'nothing left to gain today');
  assert.equal(masterReady(w, T0 + DAY), true);
  assert.equal(applySolve(w, 'cold', T0 + DAY).mastery, 'mastered');
});

// ── Mastered words ─────────────────────────────────────────────
const learned = (word: string, o: Partial<CollectedWord> = {}) =>
  ({ ...collected(word, 'sight'), reviewCount: 3, lastReviewAt: new Date(T0).toISOString(), ...o });

test('no quiz asks a mastered word, whatever its age or trouble', () => {
  const words = [learned('TERSE'), learned('LUCID', { missed: true }), learned('ODIUM', { shaky: true, doubt: 'struggled' }), learned('VENAL', { doubt: 'missed' })];
  for (const day of [0, 1, 8, 40, 400]) {
    for (const w of words) assert.equal(quizReady({ ...w, retention: retentionNow(w, T0 + day * DAY) }, T0 + day * DAY), false, `${w.word} on day ${day}`);
    assert.equal(quizNext(words, T0 + day * DAY), undefined);
  }
});

test('the words likeliest to have gone are the first a puzzle brings back', () => {
  const words = [
    { ...collected('SEDATE', 'sight') }, // known all along
    learned('RAPID'), // common
    learned('TERSE'), // uncommon
    learned('ODIUM'), // rare
    learned('LUCID', { missed: true }),
    learned('VENAL', { missed: true }), // rare, and missed once
    learned('ELOQUENT', { kept: 2, reviewCount: 5 }), // there at two checks before
  ];
  const from = (word: string) => Array.from({ length: 900 }, (_, d) => d).find((d) => fading(words.find((w) => w.word === word)!, T0 + d * DAY))!;
  assert.ok(from('VENAL') >= 7 && from('VENAL') <= from('ODIUM') && from('ODIUM') <= from('RAPID') && from('RAPID') < from('ELOQUENT'), 'a week at the least');
  const left = (word: string) => retentionNow(words.find((w) => w.word === word)!, T0 + 40 * DAY);
  assert.ok(left('VENAL') < left('LUCID') && left('LUCID') <= left('ODIUM') && left('ODIUM') < left('TERSE'));
  assert.ok(left('TERSE') < left('RAPID') && left('RAPID') < left('SEDATE'));
});

test('knowing it again puts its return off, and failing starts it over', () => {
  const w = learned('TERSE');
  const kept = applyReview(w, true, T0 + 8 * DAY);
  assert.deepEqual([kept.mastery, kept.kept], ['mastered', 1]);
  assert.ok(retentionNow(kept, T0 + 28 * DAY) > retentionNow(w, T0 + 20 * DAY));
  assert.equal(applyReview(kept, true, T0 + 9 * DAY).kept, 1, 'the next day proves nothing');
  const lost = applyReview(kept, false, T0 + 20 * DAY);
  assert.deepEqual([lost.mastery, lost.kept, studyReason(lost)], ['strong', 0, 'missed']);
  const solved = applySolve(w, 'sight', T0 + 8 * DAY);
  assert.equal(solved.kept, 1);
  assert.deepEqual([fading(w, T0 + 12 * DAY), fading(solved, T0 + 12 * DAY)], [true, false]);
});

test('the clock runs to the next words, and not for strong ones, which are for a puzzle', () => {
  const later = (m: number) => ({ ...collected('B', 'partly'), collectedAt: new Date(T0 + m * MIN).toISOString() });
  const strong = collected('RELINQUISH', 'cold');
  assert.deepEqual(quizNext([later(0), later(5), later(50), strong], T0 + 6 * MIN), { at: T0 + 30 * MIN, words: 2 });
  assert.equal(quizNext([strong], T0 + 60 * MIN), undefined);
  assert.deepEqual([754_000, 3_600_000, 18_720_000, 0].map(fmtWait), ['12:34', '1h 0m', '5h 12m', '0:00']);
});

test('changing a letter of a right answer and changing it back costs nothing', () => {
  // RAVINE: typed whole, then the crossing tried another letter and put it back.
  const answered = play(fresh(), go(A2), ...type('ARE'));
  const doubted = play(answered, go('2D'), { type: 'tap', pos: { row: 1, col: 1 } }, ...type('X'));
  assert.equal(doubted.letters['1,1'], 'X');
  const back = play({ ...doubted, cursor: { row: 1, col: 1, direction: 'down' } }, ...type('R'));
  assert.equal(back.evidence.via['1,1'], 'down', 'the crossing did type it last');
  assert.deepEqual([how(back)(A2), lettersGiven(word(A2), back.evidence)], ['sight', 0]);
  // But a letter that was there before the answer was right is still a given one.
  const helped = play(fresh(), go('2D'), ...type('AR'), go(A2), ...type('AE'));
  assert.equal(lettersGiven(word(A2), helped.evidence), 1);
  // Answered wrong first, it was not known, whatever happens after.
  const wrong = play(fresh(), go(A2), ...type('ARM'), go('3D'), ...type('TEN'));
  assert.notEqual(how(wrong)(A2), 'sight');
});

test('a long word they mostly put in themselves is theirs, though they came back or doubted it', () => {
  const answer = 'REMONSTRATE';
  const w = { id: '1A', answer, row: 0, col: 0, length: 11, direction: 'across' } as PuzzleWord;
  const p = { size: { rows: 1, cols: 11 }, solution: [[...answer]], words: [w] } as unknown as Puzzle;
  const given = { '0,1': 'E', '0,5': 'S' };
  let letters: Record<string, string> = { ...given };
  let e = lookAt(lookAt(noEvidence(), w, letters, null), w, letters, 'other');
  const put = (col: number, ch: string) => {
    const after = { ...letters, [`0,${col}`]: ch };
    e = noteTyped(p, e, { row: 0, col, direction: 'across' }, letters, after);
    letters = after;
  };
  [...answer].forEach((ch, i) => i === 1 || i === 5 || put(i, ch));
  assert.equal(howSolved(w, e), 'sight', 'came back once, with 2 of 11 letters given');
  put(0, 'D');
  put(0, 'R');
  assert.equal(howSolved(w, e), 'sight', 'DEMONSTRATE, tried once it was right, changes nothing');
  assert.equal(howSolved(w, { ...e, looks: { '1A': 3 }, got: { '1A': [9, 3, true] } }), 'partly', 'coming back again and again does');
  assert.equal(howSolved({ ...w, answer: 'LENIENT', length: 7 }, { ...noEvidence(), looks: { '1A': 2 }, got: { '1A': [7, 2, true] } }), 'cold', 'a shorter one can be tried out');
});

test('a Strong word is mastered by recalling most of it, not by filling in the rest', () => {
  const w = { id: '1A', answer: 'OBSTINATE', row: 0, col: 0, length: 9, direction: 'across' } as PuzzleWord;
  // The last `mine` letters are theirs, and it took a second look.
  const e = (mine: number): Evidence => ({ ...noEvidence(), looks: { '1A': 2 }, got: { '1A': [mine, 2, mine === 9] } });
  const how = (mine: number, was?: CollectedWord['mastery']) => howSolved(w, e(mine), false, was);
  assert.deepEqual([how(5), how(5, 'familiar'), how(5, 'strong')], ['cold', 'cold', 'partly']);
  assert.equal(how(6, 'strong'), 'partly');
  assert.equal(how(9, 'strong'), 'sight');
  assert.equal(applySolve(collected('A', 'cold'), how(5, 'strong'), T0 + DAY).mastery, 'strong');
});

test('a word says what its next step is, and when', () => {
  const at = (h: Solve, m: number) => nextStep(collected('A', h), T0 + m * MIN);
  assert.equal(at('struggled', 10), 'Next in a quiz: pick what it means in a sentence. Ready in 20 min.');
  assert.equal(at('partly', 40), 'Next in a quiz: fill in a blank with it. Ready now.');
  assert.equal(at('cold', 40), "Next: get it in a puzzle, mostly from its clue, and it's mastered. Ready tomorrow.");
  assert.match(at('sight', 40), /^Mastered\./);
});

test('cards are words the player missed or struggled with, never just new or fading', () => {
  const now = T0 + 60 * MIN;
  const live = (w: CollectedWord, retention = w.retention) => ({ ...w, retention });
  // RAPID is common, ROTE uncommon, ODIUM rare and TYRO obscure.
  const words = [
    collected('CROSSED', 'crossings'), collected('RAPID', 'struggled'), collected('ROTE', 'struggled'), collected('ODIUM', 'struggled'), collected('TYRO', 'struggled'),
    collected('NEARLY', 'partly'), collected('SIGHT', 'sight'), live(collected('FADED', 'sight'), 55),
    applyReview(collected('SLOWLY', 'crossings'), true, now, 'slow'),
    applyReview(collected('QUIZMISS', 'cold'), false, now), applyReview(collected('LATERMISS', 'cold'), false, now + MIN),
  ];
  const cards = (from: CollectedWord[]) => pickCards(from, 8).map((w) => w.word);
  assert.deepEqual(cards(words), ['LATERMISS', 'QUIZMISS', 'TYRO', 'ODIUM'], 'misses, then the rarest; the others are likely known');
  const over = words.map((w) => (w.word === 'QUIZMISS' ? applyStudy(w, true, now) : w));
  assert.deepEqual(cards(over), ['LATERMISS', 'TYRO', 'ODIUM'], 'gone over and known: off the list at once');
  assert.deepEqual(over.map((w) => w.mastery), words.map((w) => w.mastery), 'but no level moves');
  const why = (w: CollectedWord) => studyReason(w);
  const missed = applyReview(collected('ROTE', 'cold'), false, now);
  assert.equal(why(applyReview(applyStudy(missed, true, now), false, now)), 'missed', 'missed again, it is back');
  assert.equal(why(applySolve(missed, 'struggled', now)), 'missed');
  assert.equal(why(applyReview(missed, true, now + 31 * MIN)), undefined, 'a right answer does');
  assert.equal(why(applySolve(missed, 'cold', now + 31 * MIN)), undefined, 'in a puzzle too');
  assert.equal(why(applyStudy(collected('RAPID', 'cold'), false, now)), 'missed', 'however easy, if they say so');
});

test('a refresher goes over older words of every level, without getting in the way of a test', () => {
  const now = new Date(2026, 9, 20, 14).getTime();
  const old = (word: string, h: Solve, days: number, retention = 100): CollectedWord =>
    ({ ...collected(word, h), collectedAt: new Date(now - days * DAY).toISOString(), retention });
  const can = (w: CollectedWord, at = now) => canRefresh(w, at);
  assert.ok(can(old('A', 'crossings', 3)) && can(old('A', 'partly', 3)) && can(old('A', 'sight', 9, 90)));
  assert.equal(can(old('A', 'sight', 40, 60)), true, 'a mastered word, however faded');
  assert.equal(can(old('A', 'struggled', 3)), true, 'an easy word, so not one to study');
  assert.equal(can(old('TYRO', 'struggled', 3)), false, 'one to study has its own deck');
  assert.equal(can(old('A', 'cold', 3)), false, 'ready to be recalled');
  const today = old('A', 'cold', 0.2);
  assert.equal(can(today), true, 'waiting for tomorrow either way');
  assert.equal(can(today, now + 0.01 * DAY), true);
  assert.equal(can(old('A', 'partly', 0.01)), false, 'only just seen');

  const words = [
    ...['M1', 'M2', 'M3', 'M4'].map((w, i) => old(w, 'sight', 5 + i, 95 - 6 * i)),
    ...['F1', 'F2', 'F3', 'F4'].map((w, i) => old(w, 'partly', 2 + i, 90 - 8 * i)),
  ];
  const deck = (random: () => number, n = 5) => pickRefresh(words, n, now, random).map((w) => w.word);
  assert.deepEqual(deck(() => 0), ['F4', 'M4', 'F3', 'M3', 'F2'], 'the shakiest of both kinds');
  let x = 7;
  const chance = () => (x = (x * 16807) % 2147483647) / 2147483647;
  assert.ok(new Set(Array.from({ length: 20 }, () => deck(chance).join())).size > 5, 'not always the same');
  assert.equal(deck(() => 0, 20).length, 8);
});

test('a word shows its example sentence once the quiz has no more need of it', () => {
  const at = (h: Solve) => sentenceKnown(collected('A', h));
  assert.deepEqual([at('crossings'), at('struggled'), at('partly')], [false, false, false], 'still to be asked');
  assert.deepEqual([at('cold'), at('sight')], [true, true]);
});

test('a card proves nothing, and admitting a word is gone brings it back', () => {
  const now = T0 + 5 * DAY;
  const kept = applyStudy({ ...collected('A', 'sight'), retention: 80 }, true, now);
  assert.deepEqual([kept.mastery, kept.retention, studyReason(kept)], ['mastered', 80, undefined]);
  const gone = applyStudy(collected('A', 'sight'), false, now);
  assert.deepEqual([gone.mastery, studyReason(gone), quizReady(gone, now + 31 * MIN)], ['strong', 'missed', false], 'for a puzzle to master again');
  // An untested word may be mastered on sight the same day, unless its card was just read.
  const untested = collected('RAPID', 'crossings');
  assert.equal(applySolve(untested, 'sight', T0 + 60 * MIN).mastery, 'mastered');
  assert.equal(applySolve(applyStudy(untested, true, T0 + 40 * MIN), 'sight', T0 + 60 * MIN).mastery, 'strong');
});

test('mastery waits for a night: the next day, and at least eight hours', () => {
  const at = (day: number, h: number, m = 0) => new Date(2026, 9, day, h, m).getTime();
  const seen = (t: number) => ({ ...collected('TERSE', 'cold'), collectedAt: new Date(t).toISOString() });
  for (const [last, back, ready] of [
    [at(1, 23, 50), at(2, 0, 20), false], // midnight is not a night
    [at(1, 23, 50), at(2, 7, 49), false],
    [at(1, 23, 50), at(2, 7, 50), true],
    [at(1, 21), at(2, 8), true], // evening, then morning
    [at(1, 8), at(1, 20), false], // the same day, however long
    [at(1, 20), at(2, 19), true],
    [at(2, 0, 30), at(2, 8, 29), false],
    [at(2, 0, 30), at(2, 8, 30), true], // up late, then slept
    [at(1, 15), at(2, 0, 30), false], // up late, and hasn't
  ] as const) {
    const w = seen(last);
    const says = `${new Date(last).toString().slice(8, 21)} to ${new Date(back).toString().slice(8, 21)}`;
    assert.equal(masterReady(w, back), ready, says);
    // A puzzle goes by the same rule.
    assert.equal(applySolve(w, 'cold', back).mastery, ready ? 'mastered' : 'strong', says);
  }
  assert.match(nextStep(seen(at(1, 23, 50)), at(2, 0, 20)), /Ready in 8 hours\.$/, 'not "tomorrow", when it is today');
});

test('an everyday word can be the best one if its clue was sly and nothing was given', () => {
  // Starter 10: "Pink slip's message", eleven letters on an empty grid.
  const { words, e } = solved(['ORATOR', 3, 1], ['TERMINATION', 2, 0], ['ARRANGEMENT', 2, 0]);
  words[1].sly = true;
  assert.deepEqual(bestWords(words, e, false).map((b) => b.word), ['TERMINATION', 'ORATOR'], 'a plain clue is still no feat');
  const helped = solved(['TERMINATION', 2, 1]);
  helped.words[0].sly = true;
  assert.equal(bestWords(helped.words, helped.e, false).length, 0, 'nor with a letter showing');
  // A rare word still beats it.
  const rare = solved(['TERMINATION', 2, 0], ['PREHENSILE', 5, 0]);
  rare.words[0].sly = true;
  assert.equal(bestWords(rare.words, rare.e, false)[0].word, 'PREHENSILE');
});

test('an Expert clue nearly everyone gets makes no feat of a word', () => {
  const w = (answer: string, o: Partial<PuzzleWord> = {}) =>
    ({ id: answer, answer, vocab: answer, row: 0, col: 0, length: answer.length, direction: 'across', level: 3, clue: 'c', expertClue: 'x', ...o }) as PuzzleWord;
  const e: Evidence = { ...noEvidence(), got: { BALE: [4, 1, true], TENETS: [6, 1, true] }, looks: { BALE: 1, TENETS: 1 } };
  const first = (...words: PuzzleWord[]) => bestWords(words, e, false, true)[0]?.word;
  assert.equal(first(w('BALE', { plain: true }), w('TENETS', { expertClue: undefined })), 'TENETS');
  assert.equal(first(w('BALE'), w('TENETS', { expertClue: undefined })), 'BALE', 'one that is sly still does');
});

test('a good answer that was not the one is not held against the word', () => {
  // As if ART fitted the clue for ARE just as well.
  const q = { ...p, words: p.words.map((w) => (w.id === A2 ? { ...w, fair: ['ART'] } : w)) };
  const step = gameReducer(q);
  const on = (s: GameState, ...as: GameAction[]) => as.reduce(step, s);
  const start = () => initialGame(q, null);
  const clue = q.words.find((w) => w.id === A2)!;
  const fixed = on(start(), { type: 'select', word: clue }, ...type('ART'), go(A1), ...type('BAT'), { type: 'select', word: clue }, { type: 'tap', pos: { row: 1, col: 2 } }, ...type('E'));
  assert.deepEqual([fixed.evidence.missed.includes(A2), fixed.evidence.fair?.[A2]], [false, 'ART']);
  assert.equal(howSolved(clue, fixed.evidence), 'cold', 'though not on sight: another word came first');
  // Any other wrong answer still counts, also after a good one.
  const wrong = on(start(), { type: 'select', word: clue }, ...type('ARM'));
  assert.ok(wrong.evidence.missed.includes(A2));
  const then = on(start(), { type: 'select', word: clue }, ...type('ART'), { type: 'tap', pos: { row: 1, col: 2 } }, ...type('X'));
  assert.ok(then.evidence.missed.includes(A2));
});

test('a misspelling, or half a word typed over an old one, is no wrong answer', () => {
  // One long word across, in a row of its own.
  const w = { id: '1A', number: 1, direction: 'across', row: 0, col: 0, length: 9, answer: 'ASCENDANT', clue: 'x', level: 3 } as PuzzleWord;
  const q = {
    ...p, size: { rows: 1, cols: 9 }, solution: [[...w.answer]], words: [w],
    cells: Object.fromEntries([...w.answer].map((_, i) => [`0,${i}`, { across: '1A' }])),
  } as unknown as typeof p;
  const put = (e: Evidence, letters: Letters, word: string, from = 0): [Evidence, Letters] => {
    let now = letters;
    [...word].forEach((ch, i) => {
      const before = now;
      now = { ...now, [`0,${from + i}`]: ch };
      e = noteTyped(q, e, { row: 0, col: from + i, direction: 'across' }, before, now);
    });
    return [e, now];
  };
  const start = lookAt(noEvidence(), w, {}, null);
  const missed = (word: string) => put(start, {}, word)[0].missed.length > 0;
  assert.deepEqual(['ACCENDANT', 'ASCENDNAT', 'ASCENDING', 'SUPREMACY'].map(missed), [false, false, true, true]);
  const [slip, filled] = put(start, {}, 'ACCENDANT');
  assert.equal(howSolved(w, put(slip, filled, 'S', 1)[0]), 'sight', 'only a typo, put right before anything else');
  // Off to another clue first, or put right from a crossing, and it stood for a while.
  const other_ = { ...w, id: '9D' } as PuzzleWord;
  const [fixed] = put(lookAt(slip, other_, {}, w.id), filled, 'S', 1);
  assert.equal(howSolved(w, fixed), 'cold', 'known, though not on sight');
  assert.equal(misspelledAs(w, fixed), 'ACCENDANT');
  assert.equal(misspelledAs(w, put(slip, filled, 'S', 1)[0]), undefined);
  // Only the vowels off in a long word, as in CARNEVOURUS. Another word is another matter.
  assert.deepEqual(['ESCENDENT', 'ASCINDENT', 'ASCENDING'].map(missed), [true, false, true]);
  const [ear, heard] = put(start, {}, 'ASCINDENT');
  const [mended] = put(lookAt(ear, other_, {}, w.id), heard, 'ENDA', 3);
  assert.deepEqual([misspelledAs(w, mended), isMissed(mended), howSolved(w, mended)], ['ASCINDENT', false, 'cold']);
  // A finger on the next key is no mistake either, if it is put right at once.
  const [key, keyed] = put(start, {}, 'ASVENDANR');
  assert.ok(isMissed(key));
  const [near, nearly] = put(start, {}, 'ASCENDANY');
  assert.deepEqual([isMissed(put(near, nearly, 'T', 8)[0]), howSolved(w, put(near, nearly, 'T', 8)[0])], [false, 'sight']);
  void keyed;
  assert.ok(!isMissed(put(start, {}, 'ACCENDAN')[0]), 'nor is one not finished');
  // Only the last open square filled in, the rest from crossings: a guess, unless it
  // is the way people misspell the word.
  const crossed = (letter: string) => {
    const others = Object.fromEntries([...w.answer].map((ch, i) => [`0,${i}`, ch]).filter(([k]) => k !== '0,1'));
    return isMissed(put(start, others, letter, 1)[0]);
  };
  assert.deepEqual([crossed('C'), crossed('T')], [false, true]);
  // Good enough to begin with, then typed over: only the end of a word is an answer.
  const other = { ...w, fair: ['UPSURGING'] } as PuzzleWord;
  q.words[0] = other;
  const [good, full] = put(start, {}, 'UPSURGING');
  assert.ok(!isMissed(put(good, full, 'ASCE')[0]));
  assert.ok(isMissed(put(good, full, 'SUPREMACY')[0]));
});

const isMissed = (e: Evidence) => e.missed.length > 0;

test('a word spelled one square at a time with the cursor the wrong way was still answered', () => {
  const tap = (row: number, col: number): GameAction => ({ type: 'tap', pos: { row, col } });
  const across = (s: GameState, row: number, col: number) => {
    const at = play(s, tap(row, col));
    return at.cursor.direction === 'across' ? at : play(at, { type: 'turn' });
  };
  const put = (s: GameState, row: number, col: number, ch: string) => play(across(s, row, col), ...type(ch));
  // TEN, down the last column, each letter dropped into an unfinished across answer.
  const spelled = put(put(put(fresh(), 0, 2, 'T'), 1, 2, 'E'), 2, 2, 'N');
  assert.deepEqual(['0,2', '1,2', '2,2'].map((k) => spelled.evidence.via[k]), ['down', 'down', 'down']);
  assert.equal(how(spelled)('3D'), 'sight');
  // Turning the cursor for the last letter makes no difference.
  const turned = play(put(put(fresh(), 0, 2, 'T'), 1, 2, 'E'), go('3D'), tap(2, 2), ...type('N'));
  assert.equal(how({ ...turned })('3D') !== 'crossings', true);
  // Finishing one across answer after another is answering those.
  const finished = play(fresh(), go(A1), ...type('BA'), go(A2), ...type('AR'), go(A3), ...type('DE'));
  const ends = put(put(put(finished, 0, 2, 'T'), 1, 2, 'E'), 2, 2, 'N');
  assert.deepEqual(['0,2', '1,2', '2,2'].map((k) => ends.evidence.via[k]), ['across', 'across', 'across']);
  assert.equal(how(ends)('3D'), 'crossings');
});

test('a word that gave trouble is likely known unless it is rare', () => {
  assert.deepEqual(['REVERE', 'SEDATE', 'ODIUM', 'VENAL'].map((w) => startsAt(w, 'struggled').mastery),
    ['familiar', 'familiar', 'learning', 'learning']);
  assert.equal(startsAt('REVERE', 'helped').mastery, 'familiar', 'or mostly filled in for them');
  assert.equal(startsAt('REVERE', 'revealed').mastery, 'learning', 'but not when they asked for it');
  assert.equal(startsAt('REVERE', 'crossings').mastery, 'new', 'nor untested');
});

test('mastering a word gives its closest relatives a head start', () => {
  const have = [collected('RESILIENT', 'sight'), collected('ORATOR', 'cold')];
  assert.equal(knownRelative('RESILIENCE', have), 'RESILIENT');
  assert.equal(knownRelative('ORATION', have), undefined, 'strong is not yet mastered');
  assert.equal(knownRelative('ODIUM', have), undefined);
  const given = (h: Solve) => headStart('RESILIENCE', h, have);
  assert.deepEqual([given('struggled'), given('crossings'), given('sight'), given('revealed')], ['RESILIENT', 'RESILIENT', undefined, undefined]);
});

test('changing the sort keeps the order from before where words tie', () => {
  const from = (w: string, h: Solve, puzzleId: string, m: number) => ({ ...collected(w, h), puzzleId, collectedAt: new Date(T0 + m * MIN).toISOString() });
  // One puzzle's words are collected milliseconds apart, and are equally new.
  const words = [from('LUCID', 'sight', 'p1', 0), from('TERSE', 'cold', 'p2', 60), from('ODIUM', 'sight', 'p2', 60.01), from('VENAL', 'cold', 'p1', 0.01)];
  const order = (by: WordSort, before?: WordSort[]) => sortWords(words, by, before).map((w) => w.word).join(' ');
  assert.equal(order('newest'), 'ODIUM TERSE LUCID VENAL');
  assert.equal(order('rarest', ['newest']), 'ODIUM VENAL TERSE LUCID', 'the newest of the rarest');
  assert.equal(order('newest', ['rarest']), 'ODIUM TERSE VENAL LUCID', 'and the rarest of the newest');
  assert.equal(order('best', ['rarest', 'newest']), 'ODIUM LUCID VENAL TERSE', 'as far back as it takes');
  // Words with one label are equal, though some are harder than others.
  const rare = ['VENAL', 'TYRO', 'BIER', 'ODIUM', 'LUCID', 'GESTALT'].map((w) => collected(w, 'cold'));
  assert.deepEqual(new Set(rare.slice(0, 4).map((w) => rarityOf(w.word))), new Set(['Rare']));
  assert.deepEqual(
    sortWords(rare, 'rarest', sortsBefore('rarest', 'az')).map((w) => w.word),
    ['GESTALT', ...['VENAL', 'TYRO', 'BIER', 'ODIUM'].sort(), 'LUCID'],
  );
  assert.deepEqual(sortsBefore('best', 'rarest', ['newest', 'best']), ['rarest', 'newest']);
  assert.deepEqual(sortsBefore('best', 'az', ['newest']), ['az'], 'A to Z settles everything');
});

test('a quiz waits half an hour after a word\'s card was open', () => {
  const later = T0 + 3 * DAY;
  const familiar = collected('A', 'partly');
  assert.ok(quizReady(familiar, later));
  assert.equal(nextStep(familiar, later), 'Next in a quiz: fill in a blank with it. Ready now.');
  assert.match(nextStep(familiar, later, true), /with it\. Ready in 30 min, since this card gives it away\.$/);
  const looked = { ...familiar, lookedAt: new Date(later).toISOString() };
  assert.ok(!quizReady(looked, later + 29 * MIN) && quizReady(looked, later + 30 * MIN));
});

test('a mastered word that comes slowly has one more chance, in the next puzzle', () => {
  const old = (w: string) => ({ ...collected(w, 'sight'), lastReviewAt: new Date(T0).toISOString() });
  const now = T0 + DAY;
  const tomorrow = now + DAY;
  for (const how of ['partly', 'helped', 'struggled'] as Solve[]) {
    const w = { ...applySolve(old('LUCID'), how, now), seenAt: new Date(now).toISOString() };
    assert.deepEqual([w.mastery, w.shaky], ['mastered', true], how);
    assert.equal(w.lastReviewAt, old('LUCID').lastReviewAt, 'it was not a review passed');
    assert.deepEqual([fading(w, now + 3_600_000), fading(w, tomorrow)], [false, true], 'after a night, not a week');
    const kept = applySolve(w, 'sight', tomorrow);
    assert.deepEqual([kept.mastery, kept.shaky, fading(kept, tomorrow + 2 * DAY)], ['mastered', false, false]);
    assert.equal(applySolve(w, 'partly', tomorrow).mastery, 'mastered');
    assert.equal(applySolve(w, 'struggled', tomorrow).mastery, 'strong', 'twice in a row, it is one to master again');
  }
  assert.ok(!applySolve(old('LUCID'), 'cold', now).shaky);
  assert.ok(!applySolve(old('LUCID'), 'crossings', now).shaky, 'never asked');
});

test('a streak asks for half the answers, however many hints it took', () => {
  const ids = p.words.map((w) => w.id);
  const half = Math.floor(ids.length / 2);
  assert.ok(mostlyTheirs(p.words, ids.slice(0, half), []));
  assert.ok(!mostlyTheirs(p.words, ids.slice(0, half + 1), []));
  assert.ok(!mostlyTheirs(p.words, [], ['0,0', '0,1', '0,2', '1,0', '1,1', '1,2', '2,0', '2,1', '2,2']), 'all of it given');
  // Checking letters shows nothing, so it never counts against them.
  const checked = play(fresh(), ...type('BA'), { type: 'check' }, ...type('T'), { type: 'check' });
  assert.ok(mostlyTheirs(p.words, checked.evidence.helped, checked.revealed));
});

test('dailies count when they are finished on their own day', () => {
  const c = (puzzleId: string, days: string[]) => ({ puzzleId, days }) as unknown as PuzzleCompletion;
  assert.equal(dailiesOnTheDay([
    c('2026-12-30', ['2026-12-30']), c('2026-12-29', ['2026-12-31']), c('2026-12-28', ['2026-12-28', '2026-12-29']),
    c('starter-1', ['2026-12-30']), c('2026-12-27', []),
  ]), 2);
});

test('once one of a set with a part in common is in, the others can be known but not mastered', () => {
  const q = { ...p, words: p.words.map((w) => (w.id === A1 ? { ...w, kin: [A3] } : w.id === A3 ? { ...w, kin: [A1] } : w)) } as typeof p;
  const s = play(fresh(), look, ...type('BAT'), go(A3), look, ...type('DEN'));
  const of = (id: string, was?: 'strong') => howSolved(q.words.find((w) => w.id === id)!, s.evidence, false, was);
  assert.deepEqual([of(A1), of(A3), how(s)(A3)], ['sight', 'cold', 'sight']);
  assert.equal(of(A3, 'strong'), 'partly', 'which would have mastered a Strong one');
});
