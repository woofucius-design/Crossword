import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { gamesInProgress } from '@/data/savedGames';

/** Ids of unfinished puzzles, refreshed whenever the screen regains focus. */
export function useGamesInProgress(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void gamesInProgress().then((d) => {
        if (live) setIds(d);
      });
      return () => {
        live = false;
      };
    }, []),
  );
  return ids;
}
