import { useEffect, useRef, type MutableRefObject } from 'react';
import { AppState } from 'react-native';

/**
 * Solve time in whole seconds, held in a ref so ticking never re-renders the
 * grid. Stops while the app is in the background: the clock measures solving,
 * not how long a phone sat in a pocket.
 */
export function useClock(initial: number, running: boolean): MutableRefObject<number> {
  const seconds = useRef(initial);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') seconds.current += 1;
    }, 1000);
    return () => clearInterval(id);
  }, [running]);
  return seconds;
}
