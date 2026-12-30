import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { isBuilt } from '@/data/built';
import { prepare, taken, useBuilder } from '@/game/builder';
import { standing } from '@/game/yours';
import { useApp } from '@/stores/AppStore';
import { useGamesUnderway } from './useGamesInProgress';
import { useOpenPuzzle } from './useOpenPuzzle';

/** Everything about the puzzle built from a player's own words, for the screen that offers it.
 *  One is begun as soon as the screen is there, so there is seldom anything to wait for. */
export function useOwnPuzzle() {
  const { collectedWords, completions, hydrated } = useApp();
  const openPuzzle = useOpenPuzzle();
  const job = useBuilder();
  const [left] = useGamesUnderway().filter((g) => isBuilt(g.puzzle.id));
  const stand = standing(collectedWords, completions);
  const { can } = stand;
  /** They have asked for it, and it opens as soon as it is done. */
  const [waiting, setWaiting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (hydrated && can) prepare(collectedWords, completions);
      return () => setWaiting(false);
      // Words change with every answer. What matters is how they are on coming here.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hydrated, can]),
  );
  const open = useCallback(
    (id: string) => {
      setWaiting(false);
      openPuzzle(id);
      // Not under them: the button would change as the puzzle slides in.
      setTimeout(taken, 600);
    },
    [openPuzzle],
  );
  useEffect(() => {
    if (!waiting) return;
    if (job.state === 'ready') open(job.id);
    if (job.state === 'failed') setWaiting(false);
  }, [waiting, job, open]);

  const build = () => {
    if (job.state === 'ready') return open(job.id);
    prepare(collectedWords, completions);
    setWaiting(true);
  };
  return { ...stand, left, waiting, failed: job.state === 'failed', build, goOn: () => left && openPuzzle(left.puzzle.id) };
}
