import { maybeUnknown, STARTS_AT } from '@/data/retention';
import type { CollectedWord, PuzzleCompletion, Solve } from '@/types/models';

/** So many words they have told us about, or a puzzle has, before it says anything of them. */
const ENOUGH = 8;
/** And this much of them known after all. */
const MOSTLY = 0.8;
/** Only the latest count, as people get better, or out of practice. */
const LATELY = 30;

/** They got it, but not as someone who plainly knew it. */
const TROUBLE: Solve[] = ['partly', 'helped', 'struggled'];
/** Trouble that is more likely the clue's doing than the word's: it isn't a rare one. */
const doubtful = (word: string, how: Solve | undefined): boolean => !!how && TROUBLE.includes(how) && !maybeUnknown(word);

/**
 * Whether this player nearly always turns out to know the words that give them trouble, going by
 * what they say of them in the results. One tester knew 21 of 24 that weren't rare and had to say
 * so each time. For them such a word can start where saying so would have put it. Someone who is
 * still learning them doesn't say so, and nothing changes.
 *
 * Words taken on trust are never asked about, so for those it goes by the puzzle that tests them.
 */
export function usuallyKnows(words: CollectedWord[], completions: PuzzleCompletion[]): boolean {
  const mine = new Map(words.map((w) => [w.word, w]));
  const said = (w: string): boolean | undefined => {
    const knew = mine.get(w)?.knew;
    return knew?.yes == null ? undefined : knew.yes && !knew.slipped;
  };
  const answers: boolean[] = [];
  for (const { result: r } of [...completions].sort((a, b) => b.completedAt.localeCompare(a.completedAt))) {
    if (!r) continue;
    const asked = r.fresh.filter((w) => mine.has(w) && doubtful(w, r.how[w]));
    // Where they answered for none, in the results themselves, they may not have been reading.
    const read = !!r.known?.length || !!r.guessed?.length;
    for (const w of asked) {
      const { assumed, claimed, mastery } = mine.get(w)!;
      const known = said(w) ?? (assumed ? (claimed ? undefined : mastery === 'mastered') : read ? false : undefined);
      if (known !== undefined) answers.push(known);
    }
  }
  const last = answers.slice(0, LATELY);
  const known = last.filter(Boolean).length;
  return known >= ENOUGH && known >= MOSTLY * last.length;
}

/** Whether to take a word they have just met for one they know, though it gave them trouble. */
export const assumeKnown = (word: string, how: Solve, words: CollectedWord[], completions: PuzzleCompletion[]): boolean =>
  doubtful(word, how) && usuallyKnows(words, completions);

/** How it starts then: Strong on trust alone, so one struggle in a puzzle undoes it. */
export const onTrust = { ...STARTS_AT.cold, claimed: true, assumed: true as const, doubt: null };
