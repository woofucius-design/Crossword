import type { Puzzle } from '@/types/models';

type Difficulty = Puzzle['difficulty'];

/** Easiest first. */
const LEVELS: Difficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];

/**
 * What each difficulty brings that the one before didn't have. Said once, on the first
 * puzzle of that difficulty, and kept true by publish_puzzles.py: a phrase never turns
 * up in an Easy puzzle, nor a word from beyond the SAT below Hard.
 */
const NEW: Partial<Record<Difficulty, string>> = {
  Medium:
    'New in Medium: the vocab word can be the clue, and the answer a phrase that means it. “Clandestine” is HUSH HUSH. The clue says how many words.',
  Hard: 'New in Hard: ❖ marks an arcane word, rarer than anything on the SAT, and yours to collect.',
  Expert: 'New in Expert: trickier clues, and nothing tells you when an answer is more than one word.',
};

/** What to explain before a puzzle of this difficulty, given the ones already played:
 *  for someone who starts at Expert, all of it. */
export const newIn = (difficulty: Difficulty, met: string[] = []): { level: Difficulty; says: string }[] =>
  LEVELS.slice(0, LEVELS.indexOf(difficulty) + 1).flatMap((level) => {
    const says = NEW[level];
    return says && !met.includes(level) ? [{ level, says }] : [];
  });
