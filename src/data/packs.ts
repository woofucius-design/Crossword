/** Words mastered to open the first packs: one early, while a new player is keen. */
const FIRST = [10, 25, 50];
/** Then one every this many. Players can count on it, and a pack teaches nearly
 *  enough words to pay for the next. Someone who learns a few words a day gets
 *  about a pack a week. Whoever wants more than that is who extra packs are for. */
const EVERY = 50;

/** Words mastered to open the pack at this index: 10, 25, 50, 100, 150, 200... */
export const packGoal = (index: number): number => FIRST[index] ?? EVERY * (index - FIRST.length + 2);

/** Packs earned by this many mastered words, of the ones there are. */
export function packsFor(mastered: number, made: number): number {
  let n = 0;
  while (n < made && mastered >= packGoal(n)) n++;
  return n;
}

/** How far along the way from the last pack to the next, 0 to 1. From zero, every
 *  bar would look nearly full once a player has a few hundred words. */
export function packProgress(mastered: number, open: number): number {
  const from = open > 0 ? packGoal(open - 1) : 0;
  return Math.min(1, Math.max(0, (mastered - from) / (packGoal(open) - from)));
}

/** Packs earned that haven't been made yet. They open by themselves once they are, so
 *  a player who gets ahead of us loses nothing by going on. */
export const packsOwed = (mastered: number, made: number): number =>
  Math.max(0, packsFor(mastered, Infinity) - made);
