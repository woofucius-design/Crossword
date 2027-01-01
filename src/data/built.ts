import type { Puzzle, PuzzleWord } from '@/types/models';
import { runs, type Entry, type Filled, type Role } from '@/game/build';

/**
 * Puzzles built on the device. One is nothing but its id: the grid, which clue each answer
 * has, and what each word was to the player when it was made. So a puzzle left part way,
 * its results and its place in an account all work as for any other, with nothing to store.
 */

/** Vocabulary by word: its clues, each followed by how many in a hundred get it. */
interface Bank {
  words: Record<string, (string | number)[]>;
  names: string[];
  layouts: string[];
  /** 9 by 9 with places for words of eight letters. */
  eights: string[];
  /** Five rows with one word right across the middle, by its length. */
  wide: Record<string, string[]>;
}
let bank: Bank | undefined;
// eslint-disable-next-line @typescript-eslint/no-var-requires
export const wordBank = (): Bank => (bank ??= require('./bank.json') as Bank);

export type Clue = Entry['clues'][number];
/** For words that came from a pack, whose clues nobody has scored. */
const UNKNOWN_ODDS = 50;

/** The clues a word can have, always in the same order. `own` are its clues in the app. */
export function cluesFor(word: string, own: (string | undefined)[]): Clue[] {
  const row = wordBank().words[word];
  if (row) return Array.from({ length: row.length / 2 }, (_, i) => ({ text: row[i * 2] as string, odds: row[i * 2 + 1] as number }));
  return [...new Set(own)].filter((c): c is string => !!c).map((text) => ({ text, odds: UNKNOWN_ODDS }));
}

const PREFIX = 'built-';
export const isBuilt = (id: string): boolean => id.startsWith(PREFIX);
const ROLES: Role[] = ['plain', 'mine', 'other'];
const KINDS = 3;

/** The id is in the address bar, so the letters are moved along. It isn't a secret, only
 *  not something to read by accident. */
const shift = (i: number) => (i * 7 + (i >> 3) * 5 + 11) % 26;
/** Rows in a wide one, and the longest word it can go round. */
const WIDE = 5;
export const LONGEST_BUILT = 17;
/** How wide a grid of this many squares is: the squares alone say which kind it is. */
const widthOf = (squares: number): number | undefined =>
  squares === 81 ? 9 : squares % WIDE === 0 && squares >= 9 * WIDE && squares <= LONGEST_BUILT * WIDE ? squares / WIDE : undefined;
const MIXED = 'QKZWJXVBPYGFMCULDRHSNIOATE';

export function builtId(filled: Filled, roles: Map<string, Role>, stamp: number): string {
  const n = widthOf(filled.grid.length)!;
  const letters = [...filled.grid]
    .map((ch, i) => (ch === '#' ? '0' : MIXED[(ch.charCodeAt(0) - 65 + shift(i)) % 26].toLowerCase()))
    .join('');
  const marks = runs(filled.grid, n)
    .map((cells) => cells.map((x) => filled.grid[x]).join(''))
    .map((w) => String(filled.clue.get(w)! + KINDS * ROLES.indexOf(roles.get(w) ?? 'plain')))
    .join('');
  return `${PREFIX}${stamp.toString(36)}-${letters}-${marks}`;
}

interface Read { grid: string; width: number; answers: { word: string; clue: number; role: Role }[] }

/** What an id says, or undefined if it isn't one. Ids come from the address bar too. */
export function readBuilt(id: string): Read | undefined {
  const m = /^built-[a-z0-9]{1,12}-([a-z0]{45,85})-([0-8]+)$/.exec(id);
  const width = m ? widthOf(m[1].length) : undefined;
  if (!m || !width) return undefined;
  const grid = [...m[1]]
    .map((ch, i) => (ch === '0' ? '#' : String.fromCharCode(65 + ((MIXED.indexOf(ch.toUpperCase()) - shift(i) + 78) % 26))))
    .join('');
  const words = runs(grid, width).map((cells) => cells.map((x) => grid[x]).join(''));
  if (words.length !== m[2].length) return undefined;
  return {
    grid,
    width,
    answers: words.map((word, i) => ({ word, clue: Number(m[2][i]) % KINDS, role: ROLES[Math.floor(Number(m[2][i]) / KINDS)] })),
  };
}

export const BUILT_NAME = 'Your puzzle';

/** What the app knows of a word: its clues and, for vocabulary, meaning and level. */
export interface About { clues: (string | undefined)[]; definition?: string; level: number; arcane?: true; /** Other words that mean it as well. */ fair?: string[] }

export function unpackBuilt(id: string, about: (word: string) => About): Puzzle | undefined {
  const read = readBuilt(id);
  if (!read) return undefined;
  const { grid, width: n } = read;
  const rows = grid.length / n;
  const marks = new Map(read.answers.map((a) => [a.word, a]));
  const words: PuzzleWord[] = [];
  const cells: Puzzle['cells'] = {};
  let number = 0;
  for (const run of runs(grid, n)) {
    const [row, col] = [Math.floor(run[0] / n), run[0] % n];
    if (!cells[`${row},${col}`]) cells[`${row},${col}`] = { number: ++number };
    const direction = run[1] - run[0] === 1 ? 'across' : 'down';
    const answer = run.map((x) => grid[x]).join('');
    const known = about(answer);
    const clues = cluesFor(answer, known.clues);
    // A word since taken out of the app, or never in it.
    if (clues.length === 0) return undefined;
    const { clue: index, role } = marks.get(answer)!;
    const at = Math.min(index, clues.length - 1);
    const vocabulary = role !== 'plain' && !!known.definition;
    // Vocabulary is asked by its whole meaning, as this is where it is tested. A crossword's few
    // words for it are the hint.
    const meaning = vocabulary ? known.definition![0].toUpperCase() + known.definition!.slice(1) : undefined;
    const hint = [clues[at], ...clues].find((c) => c.text.toLowerCase() !== meaning?.toLowerCase())?.text;
    words.push({
      id: `${cells[`${row},${col}`].number}${direction === 'across' ? 'A' : 'D'}`,
      number: cells[`${row},${col}`].number!,
      direction, row, col,
      length: answer.length,
      answer,
      clue: meaning ?? clues[at].text,
      level: known.level,
      // Only their own words count here. Another is a word like any other until the results.
      isSATVocab: vocabulary && role === 'mine',
      arcane: role === 'mine' ? known.arcane : undefined,
      vocab: vocabulary && role === 'mine' ? answer : undefined,
      stranger: vocabulary && role === 'other' ? true : undefined,
      definition: vocabulary ? known.definition : undefined,
      fair: vocabulary ? known.fair : undefined,
      altClue: meaning ? hint : clues.length > 1 ? clues[(at + 1) % clues.length].text : undefined,
    });
  }
  const mine = words.filter((w) => w.isSATVocab);
  return {
    id,
    kind: 'built',
    number: 1,
    name: BUILT_NAME,
    size: { rows, cols: n },
    solution: Array.from({ length: rows }, (_, r) => [...grid.slice(r * n, (r + 1) * n)]),
    cells,
    words,
    difficulty: mine.some((w) => w.level >= 4) ? 'Medium' : 'Easy',
  };
}
