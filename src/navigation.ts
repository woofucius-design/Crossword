import { Platform } from 'react-native';
import type { Href, ImperativeRouter } from 'expo-router';

/** Long enough for any browser; only reached if "back" never happens. */
const GIVE_UP = 2000;

/**
 * Closes the current screen and shows `href` on the tabs underneath.
 *
 * On phones that is `dismissTo`. In a browser it means going back in history
 * and then changing the address, and the router allows the first step only
 * 100ms. Slower browsers, Safari among them, finish "back" after that, which
 * undoes the second step and leaves the player on whatever tab they came
 * from. So there we go back, wait until it has happened, then move.
 */
export function closeTo(router: ImperativeRouter, href: Href): void {
  if (Platform.OS !== 'web') {
    router.dismissTo(href);
    return;
  }
  if (!router.canGoBack()) {
    router.replace(href);
    return;
  }
  let moved = false;
  const move = () => {
    if (moved) return;
    moved = true;
    clearTimeout(timer);
    window.removeEventListener('popstate', move);
    // After the router's own listener has dealt with the same event.
    setTimeout(() => router.navigate(href), 0);
  };
  const timer = setTimeout(move, GIVE_UP);
  window.addEventListener('popstate', move);
  router.back();
}
