import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * "Add to home screen", where the browser offers it (Chrome and its relatives
 * on Android). It announces that once, early, so this listens from startup.
 *
 * Safari on iPhone is left out on purpose. It keeps a home-screen app's
 * storage apart from the browser's, so a player who added it would open it to
 * find their words and streak gone.
 */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let waiting: InstallEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we ask at a better moment
    waiting = e as InstallEvent;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    waiting = null;
    changed();
  });
}

/** Asks the browser to add the game, or undefined when it can't. */
export function useInstall(): (() => Promise<boolean>) | undefined {
  const [, update] = useState(0);
  useEffect(() => {
    const f = () => update((n) => n + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  if (!waiting) return undefined;
  return async () => {
    const event = waiting;
    if (!event) return false;
    waiting = null; // each offer can be used only once
    await event.prompt();
    const { outcome } = await event.userChoice;
    changed();
    return outcome === 'accepted';
  };
}
