import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { isBuilt } from '@/data/built';
import { currentJob, prepare, taken, useBuilder } from '@/game/builder';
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

  /** Words change with every answer, and what matters is how they are on coming here. This screen
   *  stays open under a puzzle, so the ones it was first drawn with would bring back those words. */
  const latest = useRef([collectedWords, completions] as const);
  latest.current = [collectedWords, completions];
  useFocusEffect(
    useCallback(() => {
      if (hydrated && can) prepare(...latest.current);
      return () => setWaiting(false);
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
    // Kept if it is from the words as they are now, and made again if not.
    prepare(collectedWords, completions);
    const now = currentJob();
    if (now.state === 'ready') return open(now.id);
    setWaiting(true);
  };
  return { ...stand, left, waiting, failed: job.state === 'failed', build, goOn: () => left && openPuzzle(left.puzzle.id) };
}

/** Another of their own right after one, from its results. It is built while they read those, so
 *  the button opens it at once, or as soon as it is done. Undefined when it can't be: too few
 *  words, or they are resting. */
export function useAnother(on: boolean, open: (id: string) => void, giveUp: () => void) {
  const { collectedWords, completions } = useApp();
  const job = useBuilder();
  const { can } = standing(collectedWords, completions);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (on && can) prepare(collectedWords, completions);
    // From the words as this solve left them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, can, completions.length]);
  const go = (id: string) => {
    setWaiting(false);
    open(id);
    setTimeout(taken, 600);
  };
  useEffect(() => {
    if (!waiting) return;
    if (job.state === 'ready') go(job.id);
    if (job.state === 'failed') {
      setWaiting(false);
      giveUp();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, job]);
  if (!on || !can) return undefined;
  return {
    label: waiting ? 'Building…' : 'Build another',
    onPress: () => {
      if (waiting) return;
      if (job.state === 'ready') return go(job.id);
      prepare(collectedWords, completions);
      setWaiting(true);
    },
  };
}
