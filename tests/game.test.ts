import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unpackDaily, type PackedCorpus } from '@/data/corpus';
import { gameReducer, initialGame, isWordKnown, type GameAction, type GameState } from '@/game/useGame';
import { isSolved, stepClue } from '@/game/logic';
import { fits, gridOf } from '@/data/savedGames';

// C A T S .
// O . O . B      with a black square turning every corner that matters
// D O G . E
// . . . . .
const corpus: PackedCorpus = {
  anchor: '2026-10-01',
  clues: { CAT: 'c', COD: 'c', TOG: 't', DOG: 'd', ARE: 'a' },
  sat: { DOG: ['a definition', 'an alt'] },
  puzzles: [{ g: 'CATO#ODOG', f: ['DOG'] }],
  starters: [],
  bonus: [],
};
// 3x3 ring: CAT / O#O / DOG
const p = unpackDaily(corpus, 0);
const run = gameReducer(p);
const play = (s: GameState, ...as: GameAction[]) => as.reduce(run, s);
const type = (word: string): GameAction[] =>
  [...word].map((letter) => ({ type: 'type', letter }) as const);
const fresh = () => initialGame(p, null);

test('unpacks numbering, words and SAT data from the grid alone', () => {
  assert.deepEqual(
    p.words.map((w) => [w.id, w.answer, w.row, w.col]),
    [['1A', 'CAT', 0, 0], ['1D', 'COD', 0, 0], ['2D', 'TOG', 0, 2], ['3A', 'DOG', 2, 0]],
  );
  const dog = p.words[3];
  assert.equal(dog.isSATVocab && dog.isMarquee, true);
  assert.deepEqual([dog.definition, dog.altClue], ['a definition', 'an alt']);
});

test('typing every clue in order solves the grid', () => {
  const s = play(fresh(), ...type('CAT'), ...type('DOG'), ...type('O'), ...type('O'));
  assert.equal(s.solved, true);
});

test('finishing a word moves to the next clue with gaps', () => {
  const s = play(fresh(), ...type('CAT'));
  assert.deepEqual(s.cursor, { row: 2, col: 0, direction: 'across' });
});

test('typing jumps over letters already filled from crossings', () => {
  const s = play(fresh(), { type: 'select', word: p.words[1] }, ...type('COD'));
  // Down word done; next gap-bearing clue is 2D, starting at the T.
  assert.deepEqual(s.cursor, { row: 0, col: 2, direction: 'down' });
});

test('new or replaced, a letter sends the cursor to the next gap', () => {
  const at = (s: GameState, col: number): GameState => ({
    ...s,
    cursor: { row: 0, col, direction: 'across' },
  });
  // C A _ : replacing the C skips the filled A, just as filling a blank would.
  const partial = play(fresh(), ...type('CA'));
  assert.equal(play(at(partial, 0), ...type('X')).cursor.col, 2);
  // C A T : no gaps, so replacing moves along and the word can be retyped.
  const full = play(fresh(), ...type('CAT'));
  const retyped = play(at(full, 0), ...type('DOG'));
  assert.deepEqual(['0,0', '0,1', '0,2'].map((k) => retyped.letters[k]), ['D', 'O', 'G']);
});

test('a full but wrong grid is not solved, and check marks only the wrong cell', () => {
  let s = play(fresh(), ...type('CAT'), ...type('DOG'), ...type('O'), ...type('X'));
  assert.equal(s.solved, false);
  s = play(s, { type: 'check' });
  assert.deepEqual(s.wrong, ['1,2']);
  assert.equal(s.hints, 1);
  s = play(s, { type: 'tap', pos: { row: 1, col: 2 } }, ...type('O'));
  assert.deepEqual([s.solved, s.wrong.length], [true, 0]);
});

test('clearing a letter and refilling the rest cannot fake a solve', () => {
  let s = play(fresh(), ...type('CAT'), ...type('DOG'), ...type('O'));
  s = play(s, { type: 'tap', pos: { row: 0, col: 1 } }, { type: 'erase' });
  s = play(s, { type: 'tap', pos: { row: 1, col: 2 } }, ...type('O'));
  assert.equal(s.solved, false);
  assert.equal(isSolved(p, s.letters), false);
});

test('backspace clears here first, then steps back', () => {
  let s = play(fresh(), ...type('CA'));
  s = play(s, { type: 'erase' });
  assert.deepEqual([s.cursor.col, s.letters['0,1']], [1, undefined]);
  s = play(s, { type: 'erase' }, { type: 'erase' }, { type: 'erase' });
  assert.deepEqual([s.cursor.col, Object.keys(s.letters).length], [0, 0]);
});

test('revealed letters are locked against typing and erasing', () => {
  let s = play(fresh(), { type: 'reveal', scope: 'word' });
  assert.deepEqual(['0,0', '0,1', '0,2'].map((k) => s.letters[k]), ['C', 'A', 'T']);
  s = play(s, { type: 'tap', pos: { row: 0, col: 1 } }, ...type('Z'), {
    type: 'tap',
    pos: { row: 0, col: 1 },
  }, { type: 'erase' });
  assert.equal(s.letters['0,1'], 'A');
  assert.equal(s.hints, 1);
});

test('backspace steps over a revealed letter instead of sticking on it', () => {
  let s = play(fresh(), ...type('C'), { type: 'reveal', scope: 'letter' }, ...type('T'));
  s = play(s, { type: 'tap', pos: { row: 0, col: 2 } });
  if (s.cursor.direction === 'down') s = play(s, { type: 'turn' });
  s = play(s, { type: 'erase' }, { type: 'erase' }, { type: 'erase' });
  assert.deepEqual(s.letters, { '0,1': 'A' });
});

test('checking again without changes is not another hint', () => {
  let s = play(fresh(), ...type('XAT'), { type: 'check' }, { type: 'check' });
  assert.equal(s.hints, 1);
  s = play(s, { type: 'tap', pos: { row: 0, col: 0 } }, ...type('Y'), { type: 'check' });
  assert.equal(s.hints, 2);
});

const knownWords = (s: GameState) =>
  p.words.filter((w) => isWordKnown(w, s.known)).map((w) => w.answer);

test('typing a right word tells the player nothing', () => {
  const s = play(fresh(), ...type('CAT'));
  assert.deepEqual([knownWords(s), s.hints], [[], 0]);
});

test('a check confirms finished words, and editing one takes that back', () => {
  let s = play(fresh(), ...type('CAT'), ...type('DOX'), { type: 'check' });
  assert.deepEqual([knownWords(s), s.wrong, s.allClear], [['CAT'], ['2,2'], false]);
  s = play(s, { type: 'tap', pos: { row: 0, col: 1 } }, ...type('U'));
  assert.deepEqual(knownWords(s), []);
});

test('a clean check says so once, for one hint, and an empty grid costs none', () => {
  let s = play(fresh(), { type: 'check' });
  assert.deepEqual([s.hints, s.allClear], [0, false]);
  s = play(s, ...type('CA'), { type: 'check' }, { type: 'check' });
  assert.deepEqual([s.hints, s.allClear], [1, true]);
  assert.equal(play(s, ...type('T')).allClear, false);
});

test('revealing a letter that was already right still costs a hint', () => {
  let s = play(fresh(), ...type('C'), { type: 'tap', pos: { row: 0, col: 0 } });
  s = play(s, { type: 'reveal', scope: 'letter' });
  assert.deepEqual([s.hints, s.revealed], [1, ['0,0']]);
  s = play(s, { type: 'tap', pos: { row: 0, col: 0 } }, { type: 'reveal', scope: 'letter' });
  assert.equal(s.hints, 1, 'but not twice');
});

test('a full grid says how many letters are wrong, once, for free', () => {
  let s = play(fresh(), ...type('CAT'), ...type('DXG'), ...type('O'));
  assert.equal(s.offBy, null, 'not before it is full');
  s = play(s, ...type('X'));
  assert.deepEqual([s.offBy, s.offByIsNow, s.hints, s.wrong], [2, true, 0, []]);
  // Fixing one must not move the number, or it becomes a letter-by-letter check.
  s = play(s, { type: 'tap', pos: { row: 1, col: 2 } }, ...type('O'));
  assert.deepEqual([s.offBy, s.offByIsNow], [2, false]);
  // Nor may emptying a square and filling it again.
  s = play(s, { type: 'tap', pos: { row: 2, col: 1 } }, { type: 'erase' }, ...type('Y'));
  assert.deepEqual([s.offBy, s.offByIsNow], [2, false]);
  // A check is a hint, so that does update it.
  s = play(s, { type: 'check' });
  assert.deepEqual([s.offBy, s.hints, s.wrong], [1, 1, ['2,1']]);
});

test('nothing changes after the solve', () => {
  const s = play(fresh(), ...type('CAT'), ...type('DOG'), ...type('O'), ...type('O'));
  const after = play(s, { type: 'erase' }, ...type('Z'), { type: 'check' });
  assert.deepEqual(after.letters, s.letters);
  assert.equal(after.hints, 0);
});

test('arrows move without turning, hop black squares and wrap at the edges', () => {
  const down = { type: 'move', dRow: 1, dCol: 0 } as const;
  let s = play(fresh(), { type: 'move', dRow: 0, dCol: 1 });
  assert.deepEqual(s.cursor, { row: 0, col: 1, direction: 'across' });
  s = play(s, down);
  assert.deepEqual(s.cursor, { row: 2, col: 1, direction: 'across' }, 'over the black square');
  assert.deepEqual(play(s, down).cursor, { row: 0, col: 1, direction: 'across' }, 'round to the top of the same column');
  s = play(fresh(), { type: 'move', dRow: 0, dCol: -1 });
  assert.deepEqual(s.cursor, { row: 0, col: 2, direction: 'across' }, 'and from the left edge to the right');
  assert.deepEqual(play(s, { type: 'move', dRow: 0, dCol: 1 }).cursor, { row: 0, col: 0, direction: 'across' }, 'and back');
});

test('clue stepping wraps both ways', () => {
  const first = p.words[0];
  assert.deepEqual(stepClue(p, {}, first, -1), { row: 0, col: 2, direction: 'down' });
  assert.deepEqual(stepClue(p, {}, p.words[2], 1), { row: 0, col: 0, direction: 'across' });
});

test('a saved game resumes with letters, hints and the next gap', () => {
  const s = initialGame(p, {
    letters: { '0,0': 'C', '0,1': 'A', '0,2': 'T' }, seconds: 40, hints: 2, revealed: [], known: [], assisted: false, offBy: null, fresh: [],
  });
  assert.deepEqual([s.cursor.row, s.hints], [2, 2]);
});

test('saved letters only go back into the grid they came from', () => {
  const other = unpackDaily({ ...corpus, puzzles: [{ g: 'DOGO#OCAT', f: ['DOG'] }] }, 0);
  const saved = { grid: gridOf(p) } as never;
  assert.equal(fits(saved, p), true);
  assert.equal(fits(saved, other), false);
  assert.equal(fits({} as never, p), true, 'older saves of dailies still open');
  assert.equal(fits({} as never, { ...p, kind: 'starter' }), false);
});

test('a puzzle solved before opens finished, and stays that way', () => {
  const past = {
    puzzleId: 'x', durationSeconds: 90, wordsCollected: 0, hints: 2, assisted: false,
    completedAt: '2026-12-28T10:00:00Z', days: ['2026-12-28'],
  };
  const s = initialGame(p, null, past);
  assert.ok(s.solved);
  assert.equal(s.hints, 2);
  p.solution.forEach((line, r) =>
    line.forEach((ch, c) => assert.equal(s.letters[`${r},${c}`], ch === '#' ? undefined : ch)),
  );
  const typed = gameReducer(p)(s, { type: 'type', letter: 'Q' });
  assert.deepEqual(typed.letters, s.letters);
  assert.deepEqual(initialGame(p, null).letters, {}, 'playing again starts clean');
});

test('letters marked wrong count as blanks for the cursor', () => {
  // CXT / O O / DOZ : X and Z are wrong, and a check marks them.
  const full = play(fresh(), ...type('CXT'), ...type('DOZ'), ...type('O'), ...type('O'));
  const s = play(full, { type: 'check' });
  assert.deepEqual([...s.wrong].sort(), ['0,1', '2,2']);
  assert.equal(s.letters['0,1'], 'X', 'still on the board');

  // Picking a clue lands on its wrong letter, not its start.
  assert.deepEqual(play(s, { type: 'select', word: p.words[0] }).cursor, { row: 0, col: 1, direction: 'across' });
  // Stepping goes to clues that have one.
  const from1A = play(s, { type: 'select', word: p.words[0] }, { type: 'step', by: 1 });
  assert.deepEqual(from1A.cursor, { row: 2, col: 2, direction: 'across' });

  // Fixing one goes straight to the other, over everything that is right.
  const fixed = play(s, { type: 'select', word: p.words[0] }, ...type('A'));
  assert.deepEqual([fixed.wrong, fixed.cursor.row, fixed.cursor.col], [['2,2'], 2, 2]);
  assert.equal(play(fixed, ...type('G')).solved, true);

  // Even when it is replaced with another wrong letter, which isn't marked.
  const tried = play(s, { type: 'select', word: p.words[0] }, ...type('U'));
  assert.deepEqual([tried.letters['0,1'], tried.wrong], ['U', ['2,2']]);

  // Backspace clears the red letter itself, never the good one before it.
  const erased = play(s, { type: 'select', word: p.words[0] }, { type: 'erase' });
  assert.deepEqual([erased.letters['0,1'], erased.letters['0,0']], [undefined, 'C']);
});
