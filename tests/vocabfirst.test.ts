import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPuzzle, starterIds } from '@/data/puzzles';
import { howSolved } from '@/game/evidence';
import { clueOrder, isWordFilled, keyOf, wordCells } from '@/game/logic';
import { activeWordOf, gameReducer, initialGame, type GameAction, type GameState } from '@/game/useGame';
import { chanceSince, nextForVocab } from '@/game/vocabFirst';
import type { Puzzle, PuzzleWord } from '@/types/models';

const word = (id: string, direction: 'across' | 'down', row: number, col: number, answer: string, star = false): PuzzleWord => ({
  id, number: parseInt(id, 10), direction, row, col, length: answer.length, answer, clue: id, level: 2, isSATVocab: star, vocab: star ? answer : undefined,
});
// CLASP and ENTER across the top and bottom are starred, and four words join them.
const rows = ['CLASP', 'O#C#A', 'RIOTS', 'E#R#T', 'SENDS'];
const p: Puzzle = {
  id: 'x', kind: 'starter', number: 1, name: 'x', size: { rows: 5, cols: 5 }, solution: rows.map((r) => [...r]), cells: {}, difficulty: 'Easy',
  words: [
    word('1A', 'across', 0, 0, 'CLASP', true), word('4A', 'across', 2, 0, 'RIOTS'), word('5A', 'across', 4, 0, 'SENDS', true),
    word('1D', 'down', 0, 0, 'CORES'), word('2D', 'down', 0, 2, 'ACORN'), word('3D', 'down', 0, 4, 'PASTS'),
  ],
};
const play = gameReducer(p);
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(play, s);
const type = (text: string): GameAction[] => [...text].map((letter) => ({ type: 'type', letter }));
const next: GameAction = { type: 'step', by: 1 };
const back: GameAction = { type: 'step', by: -1 };
const look: GameAction = { type: 'look' };
const on = (s: GameState) => activeWordOf(p, s.cursor).id;
const start = () => initialGame(p, null, undefined, true);

test('a first letter or two others make a real new chance', () => {
  assert.equal(chanceSince(undefined, '.....'), 'unseen');
  assert.equal(chanceSince('.....', 'C....'), 'real');
  assert.equal(chanceSince('.....', '..A..'), 'small');
  assert.equal(chanceSince('.....', '..A.P'), 'real');
  assert.equal(chanceSince('..A..', '..A..'), 'none');
  assert.equal(chanceSince('C.A..', '..A..'), 'none', 'losing one is no news');
});

test('the starred words come first, then a clue that helps with them', () => {
  let s = start();
  assert.equal(on(s), '1A');
  s = run(s, next);
  assert.equal(on(s), '5A');
  s = run(s, next);
  assert.equal(on(s), '1D', 'which gives the first letter of both');
});

test('one that gets a letter goes ahead of the blank ones, and a first letter counts as two', () => {
  const stars = (...ids: string[]): Puzzle => ({ ...p, words: p.words.map((w) => ({ ...w, isSATVocab: ids.includes(w.id) })) });
  const go = (q: Puzzle, letters: Record<string, string>, seen = {}) => nextForVocab(q, letters, seen)?.id;
  const q = stars('1A', '4A', '5A', '3D');
  assert.equal(go(q, {}), '1A', 'all blank: the order of the clues');
  // CLASP gives PASTS its first letter, and it isn't left until the other Acrosses have given theirs.
  const act = gameReducer(q);
  const s = type('CLASP').reduce(act, initialGame(q, null, undefined, true));
  assert.equal(activeWordOf(q, s.cursor).id, '3D');
  // Two in the middle of one are as good as the first of another, and three are better.
  assert.equal(go(q, { '0,4': 'P', '2,1': 'I' }), '3D');
  assert.equal(go(q, { '0,4': 'P', '2,1': 'I', '2,2': 'O', '2,3': 'T' }), '4A');
  // One they have tried wants more than that: a single letter doesn't take it ahead even of a blank.
  assert.equal(go(q, { '0,1': 'L' }), '1A');
  assert.equal(go(q, { '0,1': 'L' }, { '1A': '.....' }), '4A');
  assert.equal(go(q, { '0,1': 'L', '0,2': 'A' }, { '1A': '.....' }), '1A');
  // Of two with as much, the one not read yet.
  assert.equal(go(q, { '0,1': 'L', '0,2': 'A', '4,0': 'S' }, { '1A': '.....' }), '5A');
});

test('a word is come back to when it has a real new chance', () => {
  const s = run(start(), next, next, ...type('CORES'));
  assert.equal(on(s), '1A', 'both have their first letter now, and this is the first');
  assert.equal(on(run(s, next)), '5A');
  assert.equal(on(run(s, next, next)), '2D', 'nothing new: on to the next that helps');
  assert.equal(on(run(s, next, next, ...type('ACORN'))), '3D', 'a single letter waits while there is more help to be had');
  assert.equal(on(run(s, next, next, ...type('ACORN'), next)), '1A', 'and then has its turn');
});

test('it goes by what is filled, never by what is right', () => {
  const right = run(start(), ...type('CLASP'));
  const wrong = run(start(), ...type('CLAMP'));
  assert.equal(on(right), on(wrong));
  assert.equal(nextForVocab(p, wrong.letters, wrong.seen)?.id, nextForVocab(p, right.letters, right.seen)?.id);
  // Until a check has said so: then it is as good as empty.
  assert.ok(nextForVocab(p, right.letters, right.seen, '5A')?.id !== '1A');
  const told = run(wrong, { type: 'check' }, next, next, next, next, next, next);
  assert.ok(!told.wrong.length || clueOrder(p).some((w) => w.id === '1A' && !isWordFilled(w, { ...told.letters, ...Object.fromEntries(told.wrong.map((k) => [k, ''])) })));
});

test('back goes where they came from, and their own way is theirs', () => {
  const s = run(start(), next, next);
  assert.equal(on(run(s, back)), '5A');
  assert.equal(on(run(s, back, back)), '1A');
  const tapped = run(s, { type: 'tap', pos: { row: 2, col: 1 } });
  assert.equal(on(tapped), '4A');
  assert.equal(on(run(tapped, back)), '1D');
});

test('it never gets stuck, and ends with the usual order', () => {
  let s = start();
  const visited = new Set([on(s)]);
  for (let i = 0; i < 30; i++) {
    const was = on(s);
    s = run(s, next);
    assert.notEqual(on(s), was, 'it always moves on');
    visited.add(on(s));
  }
  assert.equal(visited.size, p.words.length, 'and leaves nothing out');
  const done = run(start(), ...type('CLASP'), ...type('SENDS'));
  assert.equal(nextForVocab(p, done.letters, done.seen), undefined);
  // Switched off, nothing is different from before.
  const off = initialGame(p, null);
  assert.deepEqual([on(off), on(run(off, next)), on(run(off, next, next, next))], ['1A', '4A', '1D']);
  assert.equal(on(run(off, next, back)), '1A');
});

test('switched on part way, it goes to a starred word at once', () => {
  const off = run(initialGame(p, null), next);
  assert.equal(on(off), '4A');
  assert.equal(on(run(off, { type: 'vocabFirst', on: true })), '5A', 'the one they have not read');
  assert.equal(on(run(off, { type: 'vocabFirst', on: true }, { type: 'vocabFirst', on: false })), '5A', 'and off again it stays put');
});

test('being brought back is no sign of trouble, but going back by oneself is', () => {
  const how = (s: GameState) => howSolved(p.words[0], s.evidence);
  // Seen empty, then with nothing worth having, then with its first letter.
  const brought = run(start(), look, next, look, next, ...type('CORES'), look, ...type('LASP'));
  assert.equal(how(brought), 'sight');
  const tap: GameAction = { type: 'select', word: p.words[0] };
  const away: GameAction = { type: 'select', word: p.words[1] };
  const kept = run(start(), look, next, look, next, ...type('CORES'), look, away, look, tap, look, away, look, tap, look, ...type('LASP'));
  assert.notEqual(how(kept), 'sight');
  // Each real chance passed up counts, whoever brought them.
  const passed = run(start(), look, next, look, next, ...type('CORES'), look, next, look, next, look, ...type('ACORN'), look, ...type('PASTS'), look);
  assert.equal(on(passed), '1A');
  assert.equal(how(run(passed, ...type('LS'))), howSolved(p.words[0], run(passed, ...type('LS')).evidence));
  assert.equal(passed.evidence.looks['1A'], 3);
});

test('every starter can be played through this way, with the starred words seen first', () => {
  for (const id of starterIds()) {
    const q = getPuzzle(id);
    const act = gameReducer(q);
    let s = initialGame(q, null, undefined, true);
    const stars = q.words.filter((w) => w.isSATVocab);
    const met = [activeWordOf(q, s.cursor).id];
    for (let i = 1; i < stars.length; i++) {
      s = act(s, { type: 'step', by: 1 });
      met.push(activeWordOf(q, s.cursor).id);
    }
    assert.deepEqual([...met].sort(), stars.map((w) => w.id).sort(), id);
    for (let i = 0; i < 2000 && !s.solved; i++) {
      const w = activeWordOf(q, s.cursor);
      const c = wordCells(w).find((x) => !s.letters[keyOf(x)]);
      s = c ? act(s, { type: 'type', letter: q.solution[c.row][c.col] }) : act(s, { type: 'step', by: 1 });
    }
    assert.ok(s.solved, id);
  }
});

test('stepping aside for a letter comes back', () => {
  const turn: GameAction = { type: 'turn' };
  // Blank, at its first square: over to the clue that crosses it, and back with the letter.
  const s = run(start(), look, turn);
  assert.equal(on(s), '1D');
  const home = run(s, ...type('CORES'));
  assert.equal(on(home), '1A', 'though 5A has not been seen yet');
  assert.equal(home.cursor.col, 1, 'at its next gap');
  assert.equal(on(run(home, next)), '5A', 'then on as usual');
  // One letter will do, wherever it is, and without the rest of that clue.
  const middle = run(start(), look, { type: 'tap', pos: { row: 0, col: 2 } }, turn);
  assert.equal(on(middle), '2D');
  assert.equal(on(run(middle, ...type('A'), next)), '1A');
  assert.equal(on(run(middle, next)), '1A', 'and without one too, as they were not done with it');
  assert.equal(on(run(middle, next, next)), '5A', 'but only the once');
  // From one aside to another, and back through both.
  const deep = run(s, { type: 'tap', pos: { row: 2, col: 0 } }, turn);
  assert.equal(on(deep), '4A');
  const up = run(deep, ...type('RIOTS'));
  assert.equal(on(up), '1D');
  assert.equal(on(run(up, ...type('COES'))), '1A');
  // Switched off, there is nothing to come back to.
  assert.equal(on(run(initialGame(p, null), turn, ...type('CORES'))), '2D', 'the usual order');
  assert.equal(howSolved(p.words[0], run(home, look, ...type('LASP')).evidence), 'sight');
});

test('off to put a mistake right, the starred clue they were on is the next again', () => {
  const tap = (row: number, col: number): GameAction => ({ type: 'tap', pos: { row, col } });
  // 1A answered wrongly, and then the app takes them to 5A.
  const s = run(start(), ...type('CLAMP'));
  assert.equal(on(s), '5A');
  // By arrow or tap to somewhere that has nothing to do with it, and a letter changed there.
  const away = run(s, { type: 'turn' }, tap(0, 3));
  assert.notEqual(on(away), '5A');
  const fixing = run(away, ...(away.cursor.direction === 'across' ? [] : [{ type: 'turn' } as GameAction]), ...type('S'));
  assert.equal(on(run(fixing, next)), '5A', 'not skipped for the ones after it');
  // Passing over another starred clue on the way doesn't count as being on it.
  const passing = run(start(), { type: 'move', dRow: 1, dCol: 0 }, { type: 'move', dRow: 1, dCol: 0 }, { type: 'move', dRow: 1, dCol: 0 }, { type: 'move', dRow: 1, dCol: 0 });
  assert.equal(on(run(passing, { type: 'select', word: p.words[5] }, next)), '1A');
  // Filled while they were away, it is not come back to.
  const filled = run(s, { type: 'select', word: p.words[5] }, look);
  assert.equal(on(run(filled, next)), '5A');
  const done = { ...filled, letters: { ...filled.letters, ...Object.fromEntries([...'SENDS'].map((ch, i) => [`4,${i}`, ch])) } };
  assert.notEqual(on(run(done, next)), '5A');
});
