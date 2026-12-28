import { isArcane, isTaught, wordLevel } from './puzzles';

export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Arcane';

/**
 * How few people know a word. It is the word's difficulty, said about the word
 * rather than the player: missing an "Easy" one would sting, and a rare one is a
 * find. Nothing for a word met in a puzzle since replaced, which has no rating.
 * Rare is as far as SAT lists go. Arcane is past them.
 */
export const rarityOf = (word: string): Rarity | undefined => {
  if (!isTaught(word)) return undefined;
  if (isArcane(word)) return 'Arcane';
  const level = wordLevel(word);
  return level >= 4 ? 'Rare' : level === 3 ? 'Uncommon' : 'Common';
};

/** Hardest first. */
export const RARITIES: Rarity[] = ['Arcane', 'Rare', 'Uncommon', 'Common'];

/** The two worth a mark. */
export const MARK: Partial<Record<Rarity, string>> = { Rare: '✦', Arcane: '❖' };

/** Said wherever the word "Arcane" may be new to someone: nothing about the name
 *  tells you it is the good one. */
export const ABOUT: Partial<Record<Rarity, string>> = {
  Arcane: 'Above and beyond the SAT: harder than anything on its word lists.',
  Rare: 'The hardest words on the SAT lists.',
};

/** Words under the name of their rarity, hardest first. Those with no rating any
 *  more, from a puzzle since replaced, come last. */
export function byRarity<T extends { word: string }>(words: T[]): { rarity?: Rarity; words: T[] }[] {
  return [...RARITIES, undefined]
    .map((rarity) => ({ rarity, words: words.filter((w) => rarityOf(w.word) === rarity) }))
    .filter((g) => g.words.length > 0);
}

/** "2 arcane, 14 rare" */
export const tally = (words: { word: string }[], of: Rarity[] = RARITIES, between = ', '): string =>
  byRarity(words)
    .filter((g) => g.rarity && of.includes(g.rarity))
    .map((g) => `${g.words.length} ${g.rarity!.toLowerCase()}`)
    .join(between);
