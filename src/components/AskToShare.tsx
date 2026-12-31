import React from 'react';
import { View } from 'react-native';
import { recallAge } from '@/account/age';
import { ShareSolvesOffer } from '@/components/ShareSolvesOffer';
import { askBeside } from '@/components/askBeside';
import type { Underway } from '@/data/savedGames';

/**
 * Asks on Home, once, whether we may see how they solve. The results ask too, but not beside a
 * suggestion to save, which a first solve always has; and whoever gives up never sees any
 * results, though they are the ones we can learn most from.
 */
export function AskToShare({ games, solves, saving }: { games: Underway[]; solves: number; /** Suggesting an account. */ saving: boolean }) {
  if (recallAge() === 'young') return null;
  if (games.length === 0 && !askBeside(solves, saving)) return null;
  return (
    <View style={{ marginBottom: 12 }}>
      <ShareSolvesOffer left={games[0]?.puzzle.name} />
    </View>
  );
}
