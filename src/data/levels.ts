import type { Puzzle } from '@/types/models';

type Difficulty = Puzzle['difficulty'];

/** Easiest first. */
export const LEVELS: Difficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];

/**
 * What each difficulty brings that the one before didn't have. Shown at the start of
 * every puzzle of that difficulty until they close it, and kept true by publish_puzzles.py:
 *   Easy     common and uncommon words
 *   Medium   and a rare one, but no phrases
 *   Hard     and a phrase, saying how many words
 *   Expert   and an arcane word, with no word counts
 * The clues get harder at every step.
 */
const NEW: Partial<Record<Difficulty, string>> = {
  Medium: 'New in Medium: ✦ rare words, the hardest on the SAT lists.',
  Hard:
    'New in Hard: the vocab word can be the clue, and the answer a phrase that means it. “Clandestine” is HUSH HUSH. The clue says how many words.',
  Expert:
    'New in Expert: ❖ arcane words, from beyond the SAT. And nothing tells you when an answer is more than one word.',
};

/** The same in full, for the list of levels that a level's name opens. */
export const ADDS: Record<Difficulty, string> = {
  Easy: 'Mostly common and uncommon words.',
  Medium: '✦ Rare words, the hardest on the SAT lists.',
  Hard:
    'Phrases. The vocab word is the clue, and the answer means it: “Clandestine” is HUSH HUSH. The clue says how many words.',
  Expert: '❖ Arcane words, from beyond the SAT. And nothing tells you when an answer is more than one word.',
};

/** What to explain before a puzzle of this difficulty, given the ones already played:
 *  for someone who starts at Expert, all of it. */
export const newIn = (difficulty: Difficulty, met: string[] = []): { level: Difficulty; says: string }[] =>
  LEVELS.slice(0, LEVELS.indexOf(difficulty) + 1).flatMap((level) => {
    const says = NEW[level];
    return says && !met.includes(level) ? [{ level, says }] : [];
  });
