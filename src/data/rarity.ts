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
