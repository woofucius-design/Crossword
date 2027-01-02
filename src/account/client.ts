import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountConfig, SESSION_KEY } from './config';
import { fetchWithTimeout } from './patience';

/** The phone apps' half: see client.web.ts. */
let client: Promise<SupabaseClient> | undefined;
let watching: { remove: () => void } | undefined;

export async function hasSession(): Promise<boolean> {
  return !!(await AsyncStorage.getItem(SESSION_KEY).catch(() => null));
}

export async function loadClient(): Promise<SupabaseClient | null> {
  if (!accountConfig) return null;
  client ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const c = createClient(accountConfig!.url, accountConfig!.key, {
      global: { fetch: fetchWithTimeout },
      auth: {
        // Nobody comes back here through a link: the code from the email is typed in.
        flowType: 'implicit',
        detectSessionInUrl: false,
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        storageKey: SESSION_KEY,
      },
    });
    // A phone puts the app to sleep without telling the library, whose timer then
    // comes too late. So it only runs while someone is looking.
    watching?.remove();
    watching = AppState.addEventListener('change', (s) =>
      void (s === 'active' ? c.auth.startAutoRefresh() : c.auth.stopAutoRefresh()),
    );
    return c;
  });
  // A failure must not be remembered as the answer.
  client.catch(() => (client = undefined));
  return client;
}

/** Ends the session on this phone, whatever the network does. */
export async function endSession(): Promise<void> {
  const c = await client?.catch(() => undefined);
  client = undefined;
  watching?.remove();
  watching = undefined;
  if (c) {
    await c.auth.stopAutoRefresh();
    const asked = c.auth.signOut({ scope: 'local' }).catch(() => {});
    await Promise.race([asked, new Promise((r) => setTimeout(r, 3000))]);
  }
  const keys = await AsyncStorage.getAllKeys().catch((): readonly string[] => []);
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(SESSION_KEY))).catch(() => {});
}
