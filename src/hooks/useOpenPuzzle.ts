import { useCallback, useRef } from 'react';
import { useRouter } from 'expo-router';

/** Opens a puzzle, ignoring the second half of a double-tap: Expo Router
 *  would stack two boards for the same date. */
export function useOpenPuzzle(): (date: string) => void {
  const router = useRouter();
  const last = useRef(0);
  return useCallback(
    (date) => {
      if (Date.now() - last.current < 800) return;
      last.current = Date.now();
      router.push(`/puzzle/${date}`);
    },
    [router],
  );
}
