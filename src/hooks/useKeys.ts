import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/**
 * A real keyboard, on the web. `onKey` says whether it used the key: one it didn't goes
 * on to the browser, so Tab and a button in focus still work. The tabs stay mounted
 * behind a puzzle, so it listens only while its screen is the one showing, and with no
 * sheet open over it. A key held down counts once, or holding A would answer the next
 * question too.
 */
export function useKeys(onKey: (key: string, onControl: boolean) => boolean) {
  const focused = useIsFocused();
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const held = e.repeat && e.key !== 'Backspace';
      const onControl = !!document.activeElement?.closest('button, a, [role="button"], [tabindex="0"]');
      if (!held && !latest.current(e.key, onControl)) return;
      if (held && !/^([a-z]|Enter)$/i.test(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [focused]);
}
