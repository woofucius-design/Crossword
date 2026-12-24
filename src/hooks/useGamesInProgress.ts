import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { gamesInProgress } from '@/data/savedGames';

/** Dates of unfinished puzzles, refreshed whenever the screen regains focus. */
export function useGamesInProgress(): Set<string> {
  const [dates, setDates] = useState<Set<string>>(() => new Set());
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void gamesInProgress().then((d) => {
        if (live) setDates(d);
      });
      return () => {
        live = false;
      };
    }, []),
  );
  return dates;
}
