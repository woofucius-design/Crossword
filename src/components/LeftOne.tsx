import React from 'react';
import { View } from 'react-native';
import { ShareSolvesOffer } from '@/components/ShareSolvesOffer';
import type { Underway } from '@/data/savedGames';

/** Asks someone who left a puzzle unfinished whether we may see how it went. They are the ones
 *  we can learn most from, and otherwise they would never be asked. */
export function LeftOne({ games, quiet }: { games: Underway[]; /** Something else is being asked. */ quiet: boolean }) {
  if (quiet || games.length === 0) return null;
  return (
    <View style={{ marginBottom: 12 }}>
      <ShareSolvesOffer left={games[0].puzzle.name} />
    </View>
  );
}
