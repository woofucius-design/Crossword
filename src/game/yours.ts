import { cluesFor, isBuilt, wordBank } from '@/data/built';
import { localISODate } from '@/data/dates';
import { aboutWord, getPuzzle, isTaught, satDefinitions } from '@/data/puzzles';
import { lastSeen, reviewOrder, saysKnew, sleptAt } from '@/data/retention';
import { learnedWords } from './remembered';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import type { Entry, Order } from './build';

/** Words in progress it takes to have a puzzle built. Fewer, and every one would be the same. */
export const TO_UNLOCK = 15;
/** The most of their words to ask for, and the least to accept. */
export const MOST = 6;
export const LEAST = 4;
const SIZE = 9;
/** Everyday entries nobody enjoys. */
const DULL = /Abbr|\bbriefly\b|for short|\b(pt|mo|co|dept|org)\./;

/** Still being learned, and short enough to go in. */
const inProgress = (w: CollectedWord): boolean =>
  w.mastery !== 'mastered' && w.word.length >= 3 && w.word.length <= SIZE && isTaught(w.word);

/** Not in front of them today, so that knowing it now says something. */
const slept = (w: CollectedWord, now: number): boolean => now >= sleptAt(w) && localISODate(new Date(lastSeen(w))) !== localISODate(new Date(now));

export interface Standing {
  /** Words in progress, and how many of them have had a night's rest. */
  learning: number;
  rested: number;
  /** Once open it stays open: getting better shouldn't close it. */
  open: boolean;
  /** Whether one can be built now. */
  can: boolean;
}

export function standing(words: CollectedWord[], completions: PuzzleCompletion[], now: number = Date.now()): Standing {
  const learning = words.filter(inProgress);
  const rested = learning.filter((w) => slept(w, now)).length;
  const open = learning.length >= TO_UNLOCK || completions.some((c) => isBuilt(c.puzzleId));
  return { learning: learning.length, rested, open, can: open && rested >= LEAST };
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
export function orderFor(words: CollectedWord[], completions: PuzzleCompletion[], now: number = Date.now()): Omit<Order, 'need'> {
  const bank = wordBank();
  const theirs = new Map(words.map((w) => [w.word, w]));
  // One they say they had all along waits behind those they are really learning.
  const targets = reviewOrder(words.filter((w) => inProgress(w) && slept(w, now)))
    .sort((a, b) => Number(saysKnew(a)) - Number(saysKnew(b)))
    .map((w) => w.word);
  const learned = new Set(learnedWords(words, completions).map((w) => w.word));
  /** Of mastered words, the ones learned here are the ones worth seeing again. */
  const pull = (w: CollectedWord) => (w.mastery !== 'mastered' ? 1 : learned.has(w.word) ? 1.2 : saysKnew(w) ? 0 : 0.5);
  // A mastered one is welcome too: it is a check that it has stuck.
  const usable = new Set([...targets, ...words.filter((w) => w.mastery === 'mastered' && slept(w, now)).map((w) => w.word)]);
  const had = cluesHad(usable, completions);
  const taught = new Set(satDefinitions().map(([w]) => w));
  const entries: Entry[] = [];
  for (const word of new Set([...Object.keys(bank.words), ...usable])) {
    // One of theirs seen today would neither count nor be a surprise.
    if (word.length > SIZE || (theirs.has(word) && !usable.has(word))) continue;
    const about = aboutWord(word);
    const role = usable.has(word) ? 'mine' : taught.has(word) ? 'other' : 'plain';
    // Rare words they don't have would be too much on top of their own hard ones.
    if (role === 'other' && (about.level >= 4 || about.arcane)) continue;
    const clues = cluesFor(word, about.clues);
    if (clues.length === 0 || (role === 'other' && clues[0].odds < 60)) continue;
    entries.push({
      word, role,
      clues: role === 'mine' ? clues.map((c) => ({ ...c, seen: had.has(`${word}|${c.text}`) })) : clues,
      dull: role === 'plain' && DULL.test(clues[0].text),
      ...(role === 'mine' ? { pull: pull(theirs.get(word)!) } : {}),
    });
  }
  return { size: SIZE, layouts: bank.layouts, entries, targets, others: 3, names: new Set(bank.names) };
}
