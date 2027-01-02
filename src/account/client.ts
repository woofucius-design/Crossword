import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountConfig, SESSION_KEY } from './config';
import { fetchWithTimeout } from './patience';
import { vault } from './vault';

/** The phone apps' half: see client.web.ts. */
// Only for this phone, and not in its backups. Readable while it is locked, because the
// session may be renewed just then.
const HERE_ONLY = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const storage = vault(AsyncStorage, {
  getItem: (k) => SecureStore.getItemAsync(k, HERE_ONLY),
  setItem: (k, v) => SecureStore.setItemAsync(k, v, HERE_ONLY),
  removeItem: (k) => SecureStore.deleteItemAsync(k, HERE_ONLY),
});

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
        storage,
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
  for (const k of keys) if (k.startsWith(SESSION_KEY)) await storage.removeItem(k).catch(() => {});
}
