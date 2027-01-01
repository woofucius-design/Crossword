import { useMemo, useReducer } from 'react';
import { nextForVocab, patternOf, type Seen } from './vocabFirst';
import type { Evidence, Puzzle, PuzzleCompletion, PuzzleWord, SavedGame } from '@/types/models';
import {
  afterType,
  enterWord,
  eraseTarget,
  isBlack,
  isFull,
  standing,
  isSolved,
  isWordFilled,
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

import {
  lookAt,
  noEvidence,
  noteChecked,
  noteErased,
  noteRevealed,
  noteTyped,
} from './evidence';

export interface GameState {
  letters: Letters;
  cursor: Cursor;
  /** Cells the last check marked wrong and that haven't been touched since. */
  wrong: string[];
  revealed: string[];
  /** Cells the player has been told are right and hasn't changed since. */
  known: string[];
  /** The last check found nothing wrong, and nothing has changed since. */
  allClear: boolean;
  /**
   * Wrong letters when the grid first filled up, or at the last full check.
   * Deliberately not kept current: a number that moved with every edit would
   * let a player find mistakes by changing letters and watching it.
   */
  offBy: number | null;
  /** No edits since `offBy` was counted. */
  offByIsNow: boolean;
  hints: number;
  solved: boolean;
  /** How each word is being solved. Not for showing before it is confirmed. */
  evidence: Evidence;
  /** The clue last looked at, so staying on it is one look. */
  lastLook: string | null;
  /** "Vocab first" is on. */
  vocabFirst: boolean;
  /** The letters each clue had when they last left it. */
  seen: Seen;
  /** The app chose the clue they are on, by "Vocab first", and not they. */
  brought: boolean;
  /** Clues they came through, for going back: with this on there is no order to reverse. */
  trail: string[];
  /** Unfinished clues they stepped aside from to a crossing one, the latest last, with the
   *  letters each had: they are after a letter, and go back once they have it. */
  aside: Aside[];
  /** Per-cell keystroke counter, drives the letter-pop. */
  pops: Record<string, number>;
}

/** A clue left by hand, with the letters it had. One that is `held` is come back to next whatever
 *  happens, and the others only once there is a new letter in them. */
interface Aside { id: string; had: string; held?: true }

export type GameAction =
  | { type: 'type'; letter: string }
  | { type: 'erase' }
  | { type: 'tap'; pos: Pos }
  | { type: 'turn' }
  | { type: 'move'; dRow: number; dCol: number }
  | { type: 'step'; by: 1 | -1 }
  | { type: 'select'; word: PuzzleWord }
  | { type: 'look' }
  | { type: 'ease' }
  | { type: 'check' }
  | { type: 'reveal'; scope: 'letter' | 'word' }
  | { type: 'finish' }
  | { type: 'vocabFirst'; on: boolean };

/** The clue under the cursor. Every open cell is crossed both ways. */
export const activeWordOf = (p: Puzzle, c: Cursor): PuzzleWord =>
  wordAt(p, c, c.direction)!;

/** `past` is an earlier solve to look back on, which opens already finished. */
export function initialGame(
  p: Puzzle,
  saved: SavedGame | null,
  past?: PuzzleCompletion,
  vocabFirst = false,
): GameState {
  const letters = past ? answersOf(p) : saved?.letters ?? {};
  const first = p.words.find((w) => w.direction === 'across')!;
  const start = enterWord(first, letters);
  // Resuming: skip ahead if the first clue is already done.
  const usual = letters[keyOf(start)] ? stepClue(p, letters, first, 1) : start;
  const seen = saved?.seen ?? {};
  const starred = vocabFirst && !past ? nextForVocab(p, letters, seen) : undefined;
  const cursor = starred ? enterWord(starred, letters) : usual;
  return {
    letters,
    cursor,
    wrong: [],
    revealed: saved?.revealed ?? [],
    known: saved?.known ?? [],
    allClear: false,
    offBy: saved?.offBy ?? null,
    offByIsNow: false,
    hints: past?.hints ?? saved?.hints ?? 0,
    solved: !!past,
    evidence: saved?.evidence ?? noEvidence(),
    lastLook: null,
    vocabFirst,
    seen,
    brought: !!starred,
    trail: [],
    aside: [],
    pops: {},
  };
}

/** Every square, filled in correctly. */
function answersOf(p: Puzzle): Letters {
  const all: Letters = {};
  p.solution.forEach((line, row) =>
    line.forEach((ch, col) => {
      if (ch !== '#') all[keyOf({ row, col })] = ch;
    }),
  );
  return all;
}

const TRAIL = 60;

export function gameReducer(p: Puzzle) {
  const act = actions(p);
  // Whatever moved them, the clue they left is noted with the letters it had. One they only
  // passed on the way, by arrow or tap, isn't: they haven't read it.
  return (s: GameState, a: GameAction): GameState => {
    const next = act(s, a);
    const [was, is] = [activeWordOf(p, s.cursor), activeWordOf(p, next.cursor)];
    if (was.id === is.id || next.solved) return next;
    const chosen = a.type === 'tap' || a.type === 'move' || a.type === 'turn' || a.type === 'select';
    const read = a.type === 'step' || a.type === 'type' || next.lastLook === was.id || s.lastLook === was.id;
    const letters = standing(next.letters, next.wrong);
    // Off to put a mistake right, or for a look elsewhere, they haven't done with the starred clue
    // they were on. It keeps its place, unless they only passed over it on the way.
    const held = next.vocabFirst && was.isSATVocab && (s.brought || s.lastLook === was.id || next.lastLook === was.id);
    const here = s.aside.findIndex((x) => x.id === is.id);
    let aside = s.aside.filter((x) => x.held);
    if (here >= 0) aside = s.aside.slice(0, here);
    else if (chosen && (held || crosses(was, is))) {
      aside = (crosses(was, is) ? s.aside : aside).filter((x) => x.id !== was.id);
      if (!isWordFilled(was, letters)) aside = [...aside, { id: was.id, had: patternOf(was, letters), ...(held ? { held: true as const } : {}) }];
    }
    return {
      ...next,
      aside,
      brought: next.vocabFirst && !chosen,
      seen: read ? { ...next.seen, [was.id]: patternOf(was, standing(next.letters, next.wrong)) } : next.seen,
      trail: a.type === 'step' && a.by === -1 ? next.trail : [...next.trail, was.id].slice(-TRAIL),
    };
  };
}

const crosses = (a: PuzzleWord, b: PuzzleWord): boolean => {
  const cells = new Set(wordCells(a).map(keyOf));
  return a.direction !== b.direction && wordCells(b).some((c) => cells.has(keyOf(c)));
};

function actions(p: Puzzle) {
  return (s: GameState, a: GameAction): GameState => {
    /** From one clue to the next, which with "Vocab first" on goes by what is worth trying. */
    const onward = (from: PuzzleWord, letters: Letters): Cursor => {
      // First of all back to the starred clue they left, or to another they got a letter for.
      for (const left of s.vocabFirst ? [...s.aside].reverse() : []) {
        const home = p.words.find((w) => w.id === left.id);
        if (!home || home.id === from.id || isWordFilled(home, letters)) continue;
        if (left.held || [...patternOf(home, letters)].some((ch, i) => ch !== '.' && ch !== left.had[i])) return enterWord(home, letters);
      }
      const seen = { ...s.seen, [from.id]: patternOf(from, letters) };
      const word = s.vocabFirst ? nextForVocab(p, letters, seen, from.id) : undefined;
      return word ? enterWord(word, letters) : stepClue(p, letters, from, 1);
    };
    const put = (keys: string[], letters: Letters): GameState => {
      const solved = isSolved(p, letters);
      const firstFull = s.offBy === null && !solved && isFull(p, letters);
      return {
        ...s,
        letters,
        wrong: s.wrong.filter((k) => !keys.includes(k)),
        known: s.known.filter((k) => letters[k] === s.letters[k]),
        allClear: false,
        pops: keys.reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), s.pops),
        offBy: firstFull ? wrongCells(p, letters).length : s.offBy,
        offByIsNow: firstFull,
        solved,
      };
    };

    switch (a.type) {
      case 'type': {
        const key = keyOf(s.cursor);
        if (s.solved) return s;
        // A revealed letter is known to be right; typing passes over it.
        const letters = s.revealed.includes(key)
          ? s.letters
          : { ...s.letters, [key]: a.letter };
        const word = activeWordOf(p, s.cursor);
        const before = standing(s.letters, s.wrong);
        const after = standing(letters, s.wrong.filter((k) => k !== key));
        const looked = lookAt(s.evidence, word, before, s.lastLook, s.brought);
        return {
          ...put([key], letters),
          evidence: noteTyped(p, looked, s.cursor, s.letters, letters),
          lastLook: word.id,
          cursor: afterType(p, after, s.cursor, !!before[key], (w) => onward(w, after)),
        };
      }
      case 'erase': {
        if (s.solved) return s;
        const cursor = eraseTarget(p, s.letters, s.cursor, s.revealed);
        const key = keyOf(cursor);
        if (!s.letters[key] || s.revealed.includes(key)) return { ...s, cursor };
        const letters = { ...s.letters };
        delete letters[key];
        const without = (ks: string[]) => ks.filter((k) => k !== key);
        return {
          ...s,
          letters,
          cursor,
          evidence: noteErased(s.evidence, key),
          wrong: without(s.wrong),
          known: without(s.known),
          allClear: false,
          offByIsNow: false,
        };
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
      case 'step': {
        const letters = standing(s.letters, s.wrong);
        const from = activeWordOf(p, s.cursor);
        if (a.by === 1) return { ...s, cursor: onward(from, letters) };
        const trail = [...s.trail];
        const last = trail.pop();
        const back = s.vocabFirst ? p.words.find((w) => w.id === last) : undefined;
        return back ? { ...s, trail, cursor: enterWord(back, letters) } : { ...s, cursor: stepClue(p, letters, from, -1) };
      }
      case 'vocabFirst': {
        const letters = standing(s.letters, s.wrong);
        // Switched on, it goes to the first of them at once.
        const word = a.on && !s.solved ? nextForVocab(p, letters, s.seen) : undefined;
        return { ...s, vocabFirst: a.on, ...(word ? { cursor: enterWord(word, letters) } : {}) };
      }
      case 'select':
        return { ...s, cursor: enterWord(a.word, standing(s.letters, s.wrong)) };
      case 'look': {
        const word = activeWordOf(p, s.cursor);
        if (s.solved || s.lastLook === word.id) return s;
        return {
          ...s,
          evidence: lookAt(s.evidence, word, standing(s.letters, s.wrong), s.lastLook, s.brought),
          lastLook: word.id,
        };
      }
      case 'ease': // an easier clue, in Expert mode
        return s.solved ? s : { ...s, hints: s.hints + 1 };
      case 'check': {
        const typed = Object.keys(s.letters);
        const wrong = wrongCells(p, s.letters);
        // Asking again without changing anything tells the player nothing
        // new, so it isn't another hint.
        const same = s.allClear || (wrong.length > 0 && wrong.join() === s.wrong.join());
        if (s.solved || same || typed.length === 0) return s;
        return {
          ...s,
          wrong,
          known: typed.filter((k) => !wrong.includes(k)),
          allClear: wrong.length === 0,
          evidence: noteChecked(p, s.evidence, s.letters),
          offBy: isFull(p, s.letters) ? wrong.length : s.offBy,
          hints: s.hints + 1,
        };
      }
      case 'finish': {
        // A built puzzle whose starred words are all in: the rest is filled for them. It is
        // no hint, and how those words were solved is already known and stays as it was.
        if (s.solved) return s;
        const letters = answersOf(p);
        const given = Object.keys(letters).filter((k) => s.letters[k] !== letters[k]);
        return { ...s, letters, wrong: [], revealed: [...s.revealed, ...given], solved: true };
      }
      case 'reveal': {
        if (s.solved) return s;
        const word = activeWordOf(p, s.cursor);
        const cells = a.scope === 'letter' ? [s.cursor as Pos] : wordCells(word);
        // Includes letters that are already right: doing nothing for those would
        // quietly confirm them for free.
        const todo = cells.filter((c) => !s.known.includes(keyOf(c)));
        if (todo.length === 0) return s;
        const letters = { ...s.letters };
        for (const c of todo) letters[keyOf(c)] = p.solution[c.row][c.col];
        const next = put(todo.map(keyOf), letters);
        return {
          ...next,
          known: [...next.known, ...todo.map(keyOf)],
          revealed: [...s.revealed, ...todo.map(keyOf)],
          hints: s.hints + 1,
          evidence: noteRevealed(s.evidence, word, todo.map(keyOf)),
          cursor: afterType(p, letters, s.cursor, false, (w) => onward(w, letters)),
        };
      }
    }
  };
}

/** Words the player knows are right: every letter checked or revealed. */
export const isWordKnown = (w: PuzzleWord, known: string[]) =>
  wordCells(w).every((c) => known.includes(keyOf(c)));

export function useGame(p: Puzzle, saved: SavedGame | null, past?: PuzzleCompletion, vocabFirst = false) {
  const reducer = useMemo(() => gameReducer(p), [p]);
  return useReducer(reducer, null, () => initialGame(p, saved, past, vocabFirst));
}
