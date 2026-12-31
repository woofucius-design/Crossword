import { readStory } from '@/game/story';
import type { Puzzle, PuzzleWord } from '@/types/models';

/**
 * The bundled puzzles, packed. A puzzle is just its filled grid; numbering,
 * word positions and clues all follow from that plus one shared clue table,
 * so nothing is stored twice and two copies can never disagree. Written by
 * puzzle-pipeline/publish_puzzles.py.
 */
export interface PackedCorpus {
  /** Date of puzzle 1. Puzzle n falls n-1 days later, with no gaps. */
  anchor: string;
  clues: Record<string, string>;
  /** SAT words only: [definition, alternate clue]. */
  sat: Record<string, [string, string]>;
  /** Tricky clues, for the words of the Expert shelf. */
  expert?: Record<string, string>;
  puzzles: PackedPuzzle[];
  /** The starter pack, in playing order. */
  starters: PackedPuzzle[];
  /** Bonus packs, in the order they open. */
  bonus: PackedPuzzle[][];
  /** Puzzles for strong solvers, open to all. */
  experts?: PackedPuzzle[];
  /** How hard the harder answers are, 3 to 5. */
  levels?: Record<string, number>;
  /** Words in `sat` from beyond any SAT list, for Hard and Expert puzzles only. */
  arcane?: string[];
  /** Words taught once and since found too common. A player may still have some. */
  dropped?: string[];
  /** Answers that are phrases: [with spaces, the SAT word that clues it]. */
  phrases?: Record<string, [string, string]>;
  /** What SAT words mean that are the whole clue to another: { BRUSQUE: ... }, for CURT. */
  clueWords?: Record<string, string>;
  /** Answers that are another form of an SAT word, and count as it: ABATED, ABATE. */
  forms?: Record<string, string>;
  /** For SAT words, others so close that knowing one mostly means knowing the rest:
   *  RESILIENT and RESILIENCE. Not all of them are in the app. */
  related?: Record<string, string[]>;
  /** For taught words, an everyday one with the same origin, and how they connect. */
  hooks?: Record<string, [word: string, note: string]>;
  /** For taught words, one or two everyday words that mean nearly the same: LAMENT, mourn. */
  like?: Record<string, string[]>;
  /** Pairs of taught words that are close, "LACONIC TERSE", and what sets the two apart. */
  apart?: Record<string, string>;
  /** For SAT words, other answers that fit their clue just as well. */
  fair?: Record<string, string[]>;
  /** A pack that isn't part of the app: see addPack. */
  extra?: { name: string; about: string; puzzles: PackedPuzzle[] };
  /** Puzzles that packs are drawn from, also not part of the app. */
  pools?: PackedPool[];
  /** Puzzles this player paid for, by id. */
  bought?: Record<string, BoughtPuzzle>;
  /** Fill-in-the-blank questions: a sentence with _ for the word, then wrong words
   *  checked not to fit. */
  context?: Record<string, [sentence: string, ...wrong: string[]]>;
  /** A sentence with _ for the word, that shows it in use and doesn't explain it, then
   *  words whose meanings would make sense there and are wrong. */
  use?: Record<string, [sentence: string, ...wrong: string[]]>;
  /** SAT words too close in meaning to tell apart in a quiz. */
  synonyms?: string[][];
}

export interface PackedPool {
  /** Starts the ids of its puzzles: `medium` has medium-1, medium-2... */
  key: string;
  /** "Medium" */
  name: string;
  /** How many of each size make a pack: { 9: 2, 11: 6, 15: 2 }. */
  mix: Record<string, number>;
  /** In order of number. Only ever added to, since players keep the numbers. */
  puzzles: PackedPuzzle[];
  /** One pack of it is a present to whoever is testing. */
  gift?: boolean;
}

/** A puzzle from a pack that was paid for, with what it needs to know about its words.
 *  It comes from the server on its own, not as part of a pool. */
export interface BoughtPuzzle {
  /** The difficulty it was sold as: "Medium" */
  level: string;
  /** Counted among those of its size: the 5 in "Medium 9×9 #5". */
  number: number;
  puzzle: PackedPuzzle;
  words: Omit<ExtraPack, 'extra' | 'pools' | 'bought'>;
}

export interface PackedPuzzle {
  /** Square grid, row by row, '#' for black. */
  g: string;
  /** Answers in the symmetric theme slots. */
  f: string[];
  /** Difficulty: 1 easy, 2 medium, 3 hard, 4 expert. */
  d?: number;
  /** Livelier or trickier clues for some answers, chosen so that every part of
   *  the grid is about as hard as the hardest. */
  k?: Record<string, string>;
  /** Answers whose clue is an SAT word that means the same, usually one too long to be
   *  an answer itself: { SHADY: 'UNSCRUPULOUS' }. */
  v?: Record<string, string>;
  /** The other clue a hint gives, for answers whose usual one says the same thing over
   *  again, or is no easier. */
  h?: Record<string, string>;
  /** Answers whose clue here is a plain one that nearly everyone gets, whatever list it is from. */
  e?: string[];
  /** On a synonym Sunday, the one clue all of `f` share... */
  c?: string;
  /** ...and what sets each of them apart, in the order of `f`. */
  n?: string[];
  /** What some of its words share: the part, what it means, and {word: what the rest means}. */
  r?: [part: string, means: string, words: Record<string, string>];
  /** The story told once it is solved: its scene, its title, and the text. See readStory. */
  s?: [scene: string, title: string, text: string];
}

const DAY = 86_400_000;

/** Calendar arithmetic on date strings, done in UTC so DST can't bend it. */
export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** A real calendar date: 2026-02-30 has the right shape but isn't one. */
export function isDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(iso);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY,
  );
}

export const starterId = (index: number) => `starter-${index + 1}`;

export function unpackDaily(corpus: PackedCorpus, index: number): Puzzle {
  const packed = corpus.puzzles[index];
  // Sundays are the big grid, the way newspapers pace a week.
  // A synonym Sunday has its own name: a sign that something is afoot.
  const title = packed.c
    ? 'In Other Words'
    : packed.g.length > 121 ? 'Sunday Challenge' : 'Daily Puzzle';
  return {
    id: addDays(corpus.anchor, index),
    kind: 'daily',
    number: index + 1,
    name: `${title} #${index + 1}`,
    ...unpackGrid(corpus, packed),
  };
}

export function unpackStarter(corpus: PackedCorpus, index: number): Puzzle {
  return {
    id: starterId(index),
    kind: 'starter',
    number: index + 1,
    name: `Starter ${index + 1}`,
    ...unpackGrid(corpus, corpus.starters[index]),
  };
}

export const bonusId = (pack: number, index: number) => `pack-${pack + 1}-${index + 1}`;

export function unpackBonus(corpus: PackedCorpus, pack: number, index: number): Puzzle {
  return {
    id: bonusId(pack, index),
    kind: 'bonus',
    number: index + 1,
    name: `Pack ${pack + 1} #${index + 1}`,
    ...unpackGrid(corpus, corpus.bonus[pack][index]),
  };
}

export const extraId = (index: number) => `extra-${index + 1}`;

export function unpackExtra(corpus: PackedCorpus, index: number): Puzzle {
  return {
    id: extraId(index),
    kind: 'bonus',
    number: index + 1,
    name: `${corpus.extra!.name} #${index + 1}`,
    ...unpackGrid(corpus, corpus.extra!.puzzles[index]),
  };
}

export const poolId = (key: string, index: number) => `${key}-${index + 1}`;

export function unpackPool(corpus: PackedCorpus, key: string, index: number): Puzzle {
  const pool = corpus.pools!.find((p) => p.key === key)!;
  const { g } = pool.puzzles[index];
  const n = Math.sqrt(g.length);
  // Counted among those of its size. The id counts all of them.
  const number = pool.puzzles.slice(0, index + 1).filter((p) => p.g.length === g.length).length;
  return {
    id: poolId(key, index),
    kind: 'pool',
    number,
    name: `${pool.name} ${n}×${n} #${number}`,
    ...unpackGrid(corpus, pool.puzzles[index]),
  };
}

export function unpackBought(corpus: PackedCorpus, id: string): Puzzle {
  const { level, number, puzzle } = corpus.bought![id];
  const n = Math.sqrt(puzzle.g.length);
  return { id, kind: 'pool', number, name: `${level} ${n}×${n} #${number}`, ...unpackGrid(corpus, puzzle) };
}

/** The words of several bought puzzles together, ready to be added to the app's. */
export function packOf(bought: Record<string, BoughtPuzzle>): ExtraPack {
  const all: ExtraPack = { clues: {}, sat: {}, bought };
  for (const { words } of Object.values(bought)) {
    for (const [k, v] of Object.entries(words) as [keyof BoughtPuzzle['words'], object][]) {
      const had = all[k] as object | undefined;
      Object.assign(all, { [k]: Array.isArray(v) ? [...new Set([...((had as string[]) ?? []), ...v])] : { ...had, ...v } });
    }
  }
  return all;
}

/** Puzzles kept outside the app, and the words they bring. */
export type ExtraPack = Pick<PackedCorpus, 'clues' | 'sat'> &
  Partial<Pick<PackedCorpus, 'levels' | 'arcane' | 'phrases' | 'forms' | 'related' | 'hooks' | 'like' | 'apart' | 'fair' | 'context' | 'use' | 'clueWords'>> &
  Pick<PackedCorpus, 'extra' | 'pools' | 'bought'>;

/** The corpus with such a pack added. What the app already has wins. */
export const addPack = (corpus: PackedCorpus, pack: ExtraPack): PackedCorpus => ({
  ...corpus,
  extra: pack.extra,
  pools: pack.pools,
  bought: pack.bought,
  clues: { ...pack.clues, ...corpus.clues },
  sat: { ...pack.sat, ...corpus.sat },
  levels: { ...pack.levels, ...corpus.levels },
  arcane: [...(corpus.arcane ?? []), ...(pack.arcane ?? [])],
  phrases: { ...pack.phrases, ...corpus.phrases },
  clueWords: { ...pack.clueWords, ...corpus.clueWords },
  forms: { ...pack.forms, ...corpus.forms },
  related: { ...pack.related, ...corpus.related },
  hooks: { ...pack.hooks, ...corpus.hooks },
  like: { ...pack.like, ...corpus.like },
  apart: { ...pack.apart, ...corpus.apart },
  fair: { ...pack.fair, ...corpus.fair },
  context: { ...pack.context, ...corpus.context },
  use: { ...pack.use, ...corpus.use },
});

export const expertId = (index: number) => `expert-${index + 1}`;

export function unpackExpert(corpus: PackedCorpus, index: number): Puzzle {
  return {
    id: expertId(index),
    kind: 'expert',
    number: index + 1,
    name: `Expert ${index + 1}`,
    ...unpackGrid(corpus, corpus.experts![index], true),
    difficulty: 'Expert',
  };
}

function unpackGrid(
  corpus: PackedCorpus,
  { g, f, d = 1, k = {}, v = {}, h = {}, c: sharedClue, n: notes = [], s: story, e = [], r: shared }: PackedPuzzle,
  /** A clue of the puzzle's own comes before the Expert one from the list. */
  ownFirst = false,
): Pick<Puzzle, 'size' | 'solution' | 'cells' | 'words' | 'theme' | 'difficulty' | 'story' | 'shared'> {
  const n = Math.sqrt(g.length);
  const at = (r: number, c: number) =>
    r < 0 || c < 0 || r >= n || c >= n ? '#' : g[r * n + c];

  const words: PuzzleWord[] = [];
  const cells: Puzzle['cells'] = {};
  const theme = new Set(f);
  const plain = new Set(e);
  let number = 0;

  const read = (r: number, c: number, dr: number, dc: number) => {
    let s = '';
    for (; at(r, c) !== '#'; r += dr, c += dc) s += at(r, c);
    return s;
  };

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (at(r, c) === '#') continue;
      const across = at(r, c - 1) === '#' && at(r, c + 1) !== '#';
      const down = at(r - 1, c) === '#' && at(r + 1, c) !== '#';
      if (!across && !down) continue;
      number += 1;
      cells[`${r},${c}`] = { number };
      for (const direction of ['across', 'down'] as const) {
        if (direction === 'across' ? !across : !down) continue;
        const answer =
          direction === 'across' ? read(r, c, 0, 1) : read(r, c, 1, 0);
        const shared = sharedClue && theme.has(answer) ? sharedClue : undefined;
        const own: string | undefined = k[answer];
        // An Expert puzzle keeps the plain clue to fall back on, for a hint.
        const playful = ownFirst || v[answer] ? undefined : own;
        // Under a shared clue, a phrase no longer stands for its SAT word.
        // A single word can stand for one in the same way, but only in this puzzle.
        const [phrase, clueWord] = shared ? [] : v[answer] ? [answer, v[answer]] : corpus.phrases?.[answer] ?? [];
        const base = corpus.forms?.[answer];
        const vocab = clueWord ?? base ?? (corpus.sat[answer] ? answer : undefined);
        const sat = vocab ? corpus.sat[vocab] : undefined;
        // The word as it is, or in a form of the puzzle's own: "Vessels".
        const clue = shared ?? (v[answer] && (own ?? v[answer][0] + v[answer].slice(1).toLowerCase())) ?? playful ?? (ownFirst ? h[answer] : undefined) ?? corpus.clues[answer];
        const expertClue = ownFirst && !shared ? own || corpus.expert?.[answer] : undefined;
        const said = (expertClue ?? clue)?.toUpperCase();
        words.push({
          id: `${number}${direction === 'across' ? 'A' : 'D'}`,
          number,
          direction,
          row: r,
          col: c,
          length: answer.length,
          answer,
          clue,
          level: corpus.levels?.[base ?? answer] ?? (sat ? 2 : 1),
          isSATVocab: !!sat,
          arcane: (vocab && corpus.arcane?.includes(vocab)) ? true : undefined,
          vocab,
          phrase,
          definition: sat?.[0],
          // For a phrase the clue is the vocabulary, so its meaning is the hint, unless that
          // would say the answer.
          // Behind a playful clue, the plain one. The word's own other clue is no
          // good for a different form of it.
          altClue: phrase ? h[answer] ?? sat?.[0] : h[answer] ? h[answer] : playful ? corpus.clues[answer] : base ? undefined : sat?.[1],
          sly: playful && !plain.has(answer) ? true : undefined,
          plain: plain.has(answer) ? true : undefined,
          fair: corpus.fair?.[answer],
          expertClue,
          clueVocab:
            vocab && said !== vocab && corpus.clueWords?.[said] ? { word: said, definition: corpus.clueWords[said] } : undefined,
          isMarquee: theme.has(answer),
        });
      }
    }
  }

  if (shared) {
    const kin = words.filter((w) => w.vocab && shared[2][w.vocab]);
    for (const w of kin) w.kin = kin.filter((x) => x !== w).map((x) => x.id);
  }

  return {
    size: { rows: n, cols: n },
    solution: Array.from({ length: n }, (_, r) => g.slice(r * n, (r + 1) * n).split('')),
    cells,
    words,
    difficulty: (['Easy', 'Medium', 'Hard', 'Expert'] as const)[d - 1],
    theme: sharedClue
      ? {
          clue: sharedClue,
          words: f.map((w, i) => ({ word: corpus.phrases?.[w]?.[0] ?? w, note: notes[i] })),
        }
      : undefined,
    ...(shared
      ? { shared: { part: shared[0], means: shared[1], words: Object.entries(shared[2]).map(([word, note]) => ({ word, note })) } }
      : {}),
    ...(story ? { story: readStory(story) } : {}),
  };
}
