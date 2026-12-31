import { AppState, Platform } from 'react-native';
import { entryOf } from './entryOf';

const ENTRY = /^(.*)\/_expo\/static\/js\/web\/(entry-[0-9a-f]+\.js)/;
/** Away less than this, and they are only glancing at something else. */
const AWAY = 60_000;
const TRIED = 'lexicon.updated';

/**
 * Loads a new version of the site when someone comes back to a tab left open. Without it a tab
 * runs the version it was opened with for days: a tester met a bug again that had been fixed.
 * What they were doing is saved on leaving, and the address stays, so they land where they were.
 */
export function watchForUpdates(): () => void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return () => {};
  const [, base, running] = Array.from(document.scripts).map((s) => ENTRY.exec(s.src)).find(Boolean) ?? [];
  if (!running) return () => {};
  let left = 0;
  const sub = AppState.addEventListener('change', async (state) => {
    if (state !== 'active') {
      left ||= Date.now();
      return;
    }
    const away = left ? Date.now() - left : 0;
    left = 0;
    // Not in the middle of logging in, which often means a look at the email.
    if (away < AWAY || /\/account/.test(window.location.pathname)) return;
    try {
      const latest = entryOf(await (await fetch(`${base}/`, { cache: 'no-store' })).text());
      // Once for each version, in case the page itself still comes from a cache.
      if (!latest || latest === running || sessionStorage.getItem(TRIED) === latest) return;
      if (document.visibilityState !== 'visible') return;
      sessionStorage.setItem(TRIED, latest);
      window.location.reload();
    } catch {
      // Offline. Another time.
    }
  });
  return () => sub.remove();
}
