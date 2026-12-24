import { useMemo, useReducer } from 'react';
import type { Puzzle, PuzzleWord, SavedGame } from '@/types/models';
import {
  afterType,
  enterWord,
  eraseTarget,
  isBlack,
  isSolved,
  keyOf,
  moveCursor,
  settle,
  stepClue,
  wordAt,
  wordCells,
  wrongCells,
  type Cursor,
  type Letters,
  type Pos,
} from './logic';

export interface GameState {
  letters: Letters;
  cursor: Cursor;
  /** Cells the last check marked wrong and that haven't been touched since. */
  wrong: string[];
  revealed: string[];
  hints: number;
  solved: boolean;
  /** Per-cell keystroke counter, drives the letter-pop. */
  pops: Record<string, number>;
}

export type GameAction =
  | { type: 'type'; letter: string }
  | { type: 'erase' }
  | { type: 'tap'; pos: Pos }
  | { type: 'turn' }
  | { type: 'move'; dRow: number; dCol: number }
  | { type: 'step'; by: 1 | -1 }
  | { type: 'select'; word: PuzzleWord }
  | { type: 'check' }
  | { type: 'reveal'; scope: 'letter' | 'word' };

/** The clue under the cursor. Every open cell is crossed both ways. */
export const activeWordOf = (p: Puzzle, c: Cursor): PuzzleWord =>
  wordAt(p, c, c.direction)!;

export function initialGame(p: Puzzle, saved: SavedGame | null): GameState {
  const letters = saved?.letters ?? {};
  const first = p.words.find((w) => w.direction === 'across')!;
  const start = enterWord(first, letters);
  // Resuming: skip ahead if the first clue is already done.
  const cursor = letters[keyOf(start)] ? stepClue(p, letters, first, 1) : start;
  return {
    letters,
    cursor,
    wrong: [],
    revealed: saved?.revealed ?? [],
    hints: saved?.hints ?? 0,
    solved: false,
    pops: {},
  };
}

export function gameReducer(p: Puzzle) {
  return (s: GameState, a: GameAction): GameState => {
    const put = (keys: string[], letters: Letters): GameState => ({
      ...s,
      letters,
      wrong: s.wrong.filter((k) => !keys.includes(k)),
      pops: keys.reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), s.pops),
      solved: isSolved(p, letters),
    });

    switch (a.type) {
      case 'type': {
        const key = keyOf(s.cursor);
        if (s.solved) return s;
        // A revealed letter is known to be right; typing passes over it.
        const letters = s.revealed.includes(key)
          ? s.letters
          : { ...s.letters, [key]: a.letter };
        return {
          ...put([key], letters),
          cursor: afterType(p, letters, s.cursor, !!s.letters[key]),
        };
      }
      case 'erase': {
        if (s.solved) return s;
        const cursor = eraseTarget(p, s.letters, s.cursor, s.revealed);
        const key = keyOf(cursor);
        if (!s.letters[key] || s.revealed.includes(key)) return { ...s, cursor };
        const letters = { ...s.letters };
        delete letters[key];
        return { ...s, letters, cursor, wrong: s.wrong.filter((k) => k !== key) };
      }
      case 'tap': {
        if (isBlack(p, a.pos)) return s;
        const same = keyOf(a.pos) === keyOf(s.cursor);
        const flipped = s.cursor.direction === 'across' ? 'down' : 'across';
        return { ...s, cursor: settle(p, a.pos, same ? flipped : s.cursor.direction) };
      }
      case 'turn':
        return {
          ...s,
          cursor: settle(p, s.cursor, s.cursor.direction === 'across' ? 'down' : 'across'),
        };
      case 'move':
        return { ...s, cursor: moveCursor(p, s.cursor, a.dRow, a.dCol) };
      case 'step':
        return {
          ...s,
          cursor: stepClue(p, s.letters, activeWordOf(p, s.cursor), a.by),
        };
      case 'select':
        return { ...s, cursor: enterWord(a.word, s.letters) };
      case 'check': {
        const wrong = wrongCells(p, s.letters);
        // Asking again without changing anything tells the player nothing
        // new, so it isn't another hint.
        const same = wrong.length > 0 && wrong.join() === s.wrong.join();
        return s.solved || same ? s : { ...s, wrong, hints: s.hints + 1 };
      }
      case 'reveal': {
        if (s.solved) return s;
        const word = activeWordOf(p, s.cursor);
        const cells = a.scope === 'letter' ? [s.cursor as Pos] : wordCells(word);
        const todo = cells.filter((c) => s.letters[keyOf(c)] !== p.solution[c.row][c.col]);
        if (todo.length === 0) return s;
        const letters = { ...s.letters };
        for (const c of todo) letters[keyOf(c)] = p.solution[c.row][c.col];
        return {
          ...put(todo.map(keyOf), letters),
          revealed: [...s.revealed, ...todo.map(keyOf)],
          hints: s.hints + 1,
          cursor: afterType(p, letters, s.cursor, false),
        };
      }
    }
  };
}

export function useGame(p: Puzzle, saved: SavedGame | null) {
  const reducer = useMemo(() => gameReducer(p), [p]);
  return useReducer(reducer, null, () => initialGame(p, saved));
}
