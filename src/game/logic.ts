import type { Puzzle, PuzzleWord } from '@/types/models';

/** Pure crossword mechanics: no React, no storage, so all of it is testable. */

export type Direction = 'across' | 'down';
export interface Pos {
  row: number;
  col: number;
}
/** Player's letters, keyed "row,col". Empty cells are absent. */
export type Letters = Record<string, string>;
export interface Cursor extends Pos {
  direction: Direction;
}

export const keyOf = (p: Pos) => `${p.row},${p.col}`;

export function wordCells(w: PuzzleWord): Pos[] {
  return Array.from({ length: w.length }, (_, i) =>
    w.direction === 'across'
      ? { row: w.row, col: w.col + i }
      : { row: w.row + i, col: w.col },
  );
}

export const isBlack = (p: Puzzle, { row, col }: Pos) =>
  (p.solution[row]?.[col] ?? '#') === '#';

export function wordAt(p: Puzzle, pos: Pos, direction: Direction): PuzzleWord | null {
  return (
    p.words.find(
      (w) =>
        w.direction === direction &&
        (direction === 'across'
          ? pos.row === w.row && pos.col >= w.col && pos.col < w.col + w.length
          : pos.col === w.col && pos.row >= w.row && pos.row < w.row + w.length),
    ) ?? null
  );
}

export const isWordCorrect = (w: PuzzleWord, letters: Letters) =>
  wordCells(w).every((c, i) => letters[keyOf(c)] === w.answer[i]);

/** "10", or "8, 2 words". Experts work out for themselves that an answer is
 *  more than one word. */
export function answerSize(w: PuzzleWord, expert = false): string {
  const parts = w.phrase?.split(' ').length ?? 1;
  return parts > 1 && !expert ? `${w.length}, ${parts} words` : `${w.length}`;
}

export const isWordFilled = (w: PuzzleWord, letters: Letters) =>
  wordCells(w).every((c) => letters[keyOf(c)]);

export const isSolved = (p: Puzzle, letters: Letters) =>
  p.words.every((w) => isWordCorrect(w, letters));

export const isFull = (p: Puzzle, letters: Letters) =>
  p.words.every((w) => isWordFilled(w, letters));

/** Filled cells that don't match the solution. */
export function wrongCells(p: Puzzle, letters: Letters): string[] {
  return Object.keys(letters).filter((k) => {
    const [r, c] = k.split(',').map(Number);
    return letters[k] !== p.solution[r][c];
  });
}

/**
 * The letters that still stand: all but the ones a check marked wrong. To the
 * player those are as good as empty, so moving to the next gap stops at them
 * too. Only for finding gaps: the letters stay on the board until replaced.
 */
export function standing(letters: Letters, wrong: string[]): Letters {
  if (wrong.length === 0) return letters;
  const left = { ...letters };
  for (const k of wrong) delete left[k];
  return left;
}

/** Clue order: all across, then all down, as printed. */
export function clueOrder(p: Puzzle): PuzzleWord[] {
  const pick = (d: Direction) =>
    p.words.filter((w) => w.direction === d).sort((a, b) => a.number - b.number);
  return [...pick('across'), ...pick('down')];
}

const at = (pos: Pos, direction: Direction): Cursor => ({
  row: pos.row,
  col: pos.col,
  direction,
});

/** Put the cursor on a cell, turning it if no word runs that way there, so a
 *  cursor always has a clue under it. */
export const settle = (p: Puzzle, pos: Pos, direction: Direction): Cursor =>
  wordAt(p, pos, direction)
    ? at(pos, direction)
    : at(pos, direction === 'across' ? 'down' : 'across');

/** Where to land when a clue is selected: its first gap, else its start. */
export function enterWord(w: PuzzleWord, letters: Letters): Cursor {
  const cells = wordCells(w);
  return at(cells.find((c) => !letters[keyOf(c)]) ?? cells[0], w.direction);
}

/** Next or previous clue, preferring ones that still have gaps. */
export function stepClue(
  p: Puzzle,
  letters: Letters,
  current: PuzzleWord,
  step: 1 | -1,
): Cursor {
  const order = clueOrder(p);
  const from = order.findIndex((w) => w.id === current.id);
  const others = Array.from(
    { length: order.length - 1 },
    (_, i) => order[(from + step * (i + 1) + order.length * 2) % order.length],
  );
  return enterWord(others.find((w) => !isWordFilled(w, letters)) ?? others[0], letters);
}

/**
 * Cursor after typing into `cur`: the word's next gap, whether the letter was
 * new or replaced another. With no gaps left, filling the last one moves on to
 * the next clue, while replacing a letter moves one square along, so a full
 * word can be retyped.
 */
export function afterType(
  p: Puzzle,
  letters: Letters,
  cur: Cursor,
  overwrote: boolean,
  /** Where to go once the word is full. */
  onward: (w: PuzzleWord) => Cursor = (w) => stepClue(p, letters, w, 1),
): Cursor {
  const w = wordAt(p, cur, cur.direction);
  if (!w) return cur;
  const cells = wordCells(w);
  const i = cells.findIndex((c) => c.row === cur.row && c.col === cur.col);
  const gap = [...cells.slice(i + 1), ...cells.slice(0, i)].find((c) => !letters[keyOf(c)]);
  if (gap) return at(gap, cur.direction);
  if (overwrote && i + 1 < cells.length) return at(cells[i + 1], cur.direction);
  // Nothing left anywhere: stay, so a wrong last letter is under the cursor.
  return isFull(p, letters) ? cur : onward(w);
}

/** Backspace clears this cell, or steps back and clears that one. Locked
 *  (revealed) cells are stepped over like empty ones. */
export function eraseTarget(
  p: Puzzle,
  letters: Letters,
  cur: Cursor,
  locked: string[] = [],
): Cursor {
  if (letters[keyOf(cur)] && !locked.includes(keyOf(cur))) return cur;
  const back =
    cur.direction === 'across'
      ? { row: cur.row, col: cur.col - 1 }
      : { row: cur.row - 1, col: cur.col };
  return isBlack(p, back) ? cur : at(back, cur.direction);
}

/**
 * What the clue bar calls a vocabulary clue. Where a puzzle has a word from beyond the
 * SAT, all of them get the same name: marking that one, or leaving it out of "SAT word",
 * would be a hint, and it is better found out at the end. Asking for help with it gives
 * it away, and tells them it isn't just them.
 */
export function vocabTag(p: Puzzle, w: PuzzleWord, helped: boolean): string | undefined {
  if (!w.isSATVocab) return undefined;
  if (w.arcane && helped) return '❖ ARCANE';
  if (p.kind === 'built') return '★ YOUR WORD';
  return p.words.some((x) => x.arcane) ? '★ VOCAB WORD' : '★ SAT WORD';
}

/** Arrow keys only move, hopping over black squares and round from one edge to the
 *  other of the same row or column. The typing direction is left alone: turning is
 *  Space's job, so each key does one thing. */
export function moveCursor(p: Puzzle, cur: Cursor, dRow: number, dCol: number): Cursor {
  let { row, col } = cur;
  do {
    row = (row + dRow + p.size.rows) % p.size.rows;
    col = (col + dCol + p.size.cols) % p.size.cols;
  } while (isBlack(p, { row, col }));
  return settle(p, { row, col }, cur.direction);
}
