import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { gamesInProgress, gamesUnderway, onGames, type Underway } from '@/data/savedGames';

/** Ids of unfinished puzzles, refreshed whenever the screen regains focus. */
export const useGamesInProgress = (): Set<string> => useOnFocus(gamesInProgress, NONE);

/** The same puzzles with how far along they are, the last one played first. */
export const useGamesUnderway = (): Underway[] => useOnFocus(gamesUnderway, EMPTY);

const NONE = new Set<string>();
const EMPTY: Underway[] = [];

/** Read once the screen has focus, and again each time it comes back. */
function useOnFocus<T>(read: () => Promise<T>, before: T): T {
  const [found, setFound] = useState(before);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      const look = () =>
        void read().then((d) => {
          if (live) setFound(d);
        });
      look();
      // Another device's may turn up while they are looking.
      const stop = onGames(look);
      return () => {
        live = false;
        stop();
      };
    }, [read]),
  );
  return found;
}
