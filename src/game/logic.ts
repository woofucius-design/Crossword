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
 * Cursor after typing into `cur`. Filling a gap jumps to the word's next gap
 * and then on to the next clue; overwriting a letter just moves along, since
 * someone fixing a word means to retype what follows.
 */
export function afterType(
  p: Puzzle,
  letters: Letters,
  cur: Cursor,
  overwrote: boolean,
): Cursor {
  const w = wordAt(p, cur, cur.direction);
  if (!w) return cur;
  const cells = wordCells(w);
  const i = cells.findIndex((c) => c.row === cur.row && c.col === cur.col);
  if (overwrote && i + 1 < cells.length) return at(cells[i + 1], cur.direction);
  const gap = [...cells.slice(i + 1), ...cells.slice(0, i)].find((c) => !letters[keyOf(c)]);
  if (gap) return at(gap, cur.direction);
  // Nothing left anywhere: stay, so a wrong last letter is under the cursor.
  return isFull(p, letters) ? cur : stepClue(p, letters, w, 1);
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

/** Arrow keys: turn first, then travel, hopping over black squares. */
export function moveCursor(p: Puzzle, cur: Cursor, dRow: number, dCol: number): Cursor {
  const direction: Direction = dRow === 0 ? 'across' : 'down';
  if (direction !== cur.direction && wordAt(p, cur, direction)) return at(cur, direction);
  let { row, col } = cur;
  do {
    row += dRow;
    col += dCol;
    if (row < 0 || col < 0 || row >= p.size.rows || col >= p.size.cols) return cur;
  } while (isBlack(p, { row, col }));
  return settle(p, { row, col }, direction);
}
