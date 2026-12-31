import { cluesFor, isBuilt, LONGEST_BUILT, wordBank } from '@/data/built';
import { aboutWord, getPuzzle, isTaught, satDefinitions } from '@/data/puzzles';
import { fading, reviewOrder, saysKnew, sleptAt } from '@/data/retention';
import { learnedWords } from './remembered';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import type { Entry, Order } from './build';

/** Strong words it takes to have puzzles built. It is where they get mastered. */
export const TO_UNLOCK = 4;
/** The least of their words that makes a puzzle theirs, in a square one. */
export const LEAST = 4;
/** The longest word an ordinary 9 by 9 has room for. */
const SHORT = 7;
/** Strong and Familiar words it takes to fill puzzles with no help from the rest. */
const ENOUGH = 12;
/** They know what it means, so coming up with it is a fair thing to ask. A word still at
 *  Learning, or never asked, has a quiz to teach it first, and in here would be a guess. */
const known = (w: CollectedWord): boolean => w.mastery === 'strong' || w.mastery === 'familiar';
/** Everyday entries nobody enjoys. */
const DULL = /Abbr|\bbriefly\b|for short|\b(pt|mo|co|dept|org)\./;

/** Still being learned, and a word some puzzle can hold. */
const inProgress = (w: CollectedWord): boolean =>
  w.mastery !== 'mastered' && w.word.length >= 3 && w.word.length <= LONGEST_BUILT && isTaught(w.word);

/** Not in front of them since last night, so that knowing it now says something. */
const slept = (w: CollectedWord, now: number): boolean => now >= sleptAt(w);

/**
 * What to build. A 9 by 9 holds the most of their words, but none over seven letters. So
 * there are others with places for eight, and wide ones round a single long word.
 */
export type Shape = 'square' | 'eight' | { long: string };

export interface Standing {
  /** Words in progress, how many have had a night's rest, and how many are Strong. */
  learning: number;
  rested: number;
  strong: number;
  /** Strong ones that a puzzle could master now. */
  ready: number;
  /** Once open it stays open: mastering them shouldn't close it. */
  open: boolean;
  /** Whether one can be built now. */
  can: boolean;
}

/** The kinds that have what they need, given words that have rested. */
function shapesFor(rested: CollectedWord[]): { square: boolean; eights: CollectedWord[]; longs: CollectedWord[] } {
  const strong = rested.filter((w) => w.mastery === 'strong');
  const short = rested.filter((w) => w.word.length <= SHORT).length;
  // Beside a long word there has to be something else of theirs.
  const enough = short >= LEAST - 1;
  return {
    square: short >= LEAST,
    eights: enough ? strong.filter((w) => w.word.length === SHORT + 1) : [],
    longs: enough ? strong.filter((w) => w.word.length > SHORT + 1) : [],
  };
}

export function standing(words: CollectedWord[], completions: PuzzleCompletion[], now: number = Date.now()): Standing {
  const learning = words.filter(inProgress);
  const rested = learning.filter((w) => slept(w, now));
  const strong = learning.filter((w) => w.mastery === 'strong');
  const open = strong.length >= TO_UNLOCK || completions.some((c) => isBuilt(c.puzzleId));
  const { square, eights, longs } = shapesFor(rested);
  return {
    learning: learning.length,
    rested: rested.length,
    strong: strong.length,
    ready: strong.filter((w) => slept(w, now)).length,
    open,
    can: open && (square || eights.length > 0 || longs.length > 0),
  };
}

/** Clues they have had for these words already, as WORD|clue. */
function cluesHad(words: Set<string>, completions: PuzzleCompletion[]): Set<string> {
  const out = new Set<string>();
  for (const c of completions) {
    if (!c.result || !Object.keys(c.result.how).some((w) => words.has(w))) continue;
    const puzzle = getPuzzle(c.puzzleId);
    if (puzzle.id !== c.puzzleId) continue;
    for (const w of puzzle.words) if (words.has(w.answer)) out.add(`${w.answer}|${w.expertClue ?? w.clue}`);
  }
  return out;
}

/** What to build for this player, short of how many of their words it should hold. */
export function orderFor(
  words: CollectedWord[], completions: PuzzleCompletion[], now: number = Date.now(), shape: Shape = 'square',
): Omit<Order, 'need'> {
  const bank = wordBank();
  const long = typeof shape === 'object' ? shape.long : undefined;
  const fits = (w: string) => w.length <= (shape === 'eight' ? SHORT + 1 : SHORT) || w === long;
  const theirs = new Map(words.map((w) => [w.word, w]));
  // One they say they had all along waits behind those they are really learning.
  const rested = words.filter((w) => inProgress(w) && slept(w, now) && fits(w.word));
  const enough = rested.filter(known).length >= ENOUGH;
  const wanted = reviewOrder(enough ? rested.filter(known) : rested)
    .sort((a, b) => Number(saysKnew(a)) - Number(saysKnew(b)));
  const targets = wanted.map((w) => w.word);
  // The long word it is all for, then those it could master, then Familiar ones.
  const turn = new Map(wanted.map((w) => [w.word, w.mastery === 'strong' ? (w.word.length > SHORT ? 0 : 1) : known(w) ? 2 : 3]));
  const learned = new Set(learnedWords(words, completions).map((w) => w.word));
  /** Of mastered words, those that may be going are the ones worth seeing again, then the
   *  ones learned here. This is where a mastered word is checked. */
  const pull = (w: CollectedWord) =>
    w.mastery === 'strong' ? 1.5 : w.mastery === 'familiar' ? 1 : w.mastery !== 'mastered' ? 0 : saysKnew(w) ? 0 : fading(w, now) ? 1.3 : learned.has(w.word) ? 1.1 : 0.4;
  // Mastered ones fill in round them, which is how they are checked.
  const usable = new Set([...targets, ...words.filter((w) => w.mastery === 'mastered' && slept(w, now)).map((w) => w.word)]);
  const had = cluesHad(usable, completions);
  const taught = new Set(satDefinitions().map(([w]) => w));
  const entries: Entry[] = [];
  for (const word of new Set([...Object.keys(bank.words), ...usable])) {
    // One of theirs seen today would neither count nor be a surprise.
    if (!fits(word) || (theirs.has(word) && !usable.has(word))) continue;
    const about = aboutWord(word);
    const role = usable.has(word) ? 'mine' : taught.has(word) ? 'other' : 'plain';
    // Rare words they don't have would be too much on top of their own hard ones.
    if (role === 'other' && (about.level >= 4 || about.arcane)) continue;
    const clues = cluesFor(word, about.clues);
    if (clues.length === 0 || (role === 'other' && clues[0].odds < 60)) continue;
    entries.push({
      word, role,
      clues: role === 'mine' ? clues.map((c) => ({ ...c, seen: had.has(`${word}|${c.text}`) })) : clues,
      meaning: role === 'plain' ? undefined : about.definition,
      dull: role === 'plain' && DULL.test(clues[0].text),
      ...(role === 'mine' ? { pull: pull(theirs.get(word)!) } : {}),
    });
  }
  return {
    size: long ? long.length : 9,
    layouts: long ? bank.wide[long.length] : shape === 'eight' ? bank.eights : bank.layouts,
    entries, targets, turn, others: 3, names: new Set(bank.names),
  };
}

/** Something to try building: how many of their words to ask for, and how long, in
 *  milliseconds of work, before settling for fewer. */
export interface Plan { shape: Shape; tries: [need: number, patience: number][] }

const TRIES = {
  square: [[6, 900], [5, 3500], [LEAST, 12000]],
  eight: [[5, 1500], [LEAST, 5000], [3, 5000]],
  // Its short places take only their shortest words. With few of those, one round the long
  // word alone is still the only way to master it.
  wide: [[4, 1200], [3, 2000], [2, 3000], [1, 5000]],
} as const;

/**
 * What to build next, best first, so that there is always something to fall back on. The
 * kinds take turns, wide ones most often: each can master only one long word, while a
 * square one sees to several short ones at once.
 */
export function plansFor(
  words: CollectedWord[], completions: PuzzleCompletion[], now: number = Date.now(), random: () => number = Math.random,
): Plan[] {
  const rested = words.filter((w) => inProgress(w) && slept(w, now));
  const { square, eights, longs } = shapesFor(rested);
  const plan = (shape: Shape): Plan => ({ shape, tries: TRIES[typeof shape === 'object' ? 'wide' : shape].map(([n, ms]) => [n, ms]) });
  const some = [...longs].sort(() => random() - 0.5).slice(0, 2).map((w) => plan({ long: w.word }));
  const kinds = [some, square ? [plan('square')] : [], some, eights.length > 0 ? [plan('eight')] : [], square ? [plan('square')] : []];
  const first = completions.filter((c) => isBuilt(c.puzzleId)).length % kinds.length;
  const order = [...kinds.slice(first), ...kinds.slice(0, first)].flat();
  return order.filter((x, i) => order.findIndex((y) => JSON.stringify(y.shape) === JSON.stringify(x.shape)) === i);
}
