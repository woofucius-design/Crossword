import type { SupabaseClient } from '@supabase/supabase-js';
import { accountConfig, SESSION_KEY } from './config';

let client: Promise<SupabaseClient> | undefined;

/** A stalled connection has to fail, or it would hold up logging out. */
const TIMEOUT = 12_000;
const fetchWithTimeout: typeof fetch = (input, init) => {
  const stop = new AbortController();
  const id = setTimeout(() => stop.abort(), TIMEOUT);
  init?.signal?.addEventListener('abort', () => stop.abort());
  return fetch(input, { ...init, signal: stop.signal }).finally(() => clearTimeout(id));
};

/**
 * Loaded only when an account is involved. Most visitors never log in, and a
 * friend opening a shared link shouldn't wait for code they won't use.
 */
export async function loadClient(): Promise<SupabaseClient | null> {
  if (!accountConfig) return null;
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(accountConfig!.url, accountConfig!.key, {
      global: { fetch: fetchWithTimeout },
      auth: {
        // The code that comes back in the address bar is useless without a
        // secret kept in this browser, unlike a token in the URL.
        flowType: 'pkce',
        // The library would also end a good session over an error in the
        // address, so any link could log someone out. AccountProvider reads
        // Google's reply instead.
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
        storageKey: SESSION_KEY,
      },
    }),
  );
  // A failed download must not be remembered as the answer.
  client.catch(() => (client = undefined));
  return client;
}

/**
 * Ends the session in this browser, whatever the network does. The library
 * keeps the session when its server can't be reached, which on a shared
 * computer would let the next person into the account.
 */
export async function endSession(): Promise<void> {
  const c = await client?.catch(() => undefined);
  client = undefined;
  if (c) {
    await c.auth.stopAutoRefresh();
    // Local: logging out here must not end the session on their phone.
    const asked = c.auth.signOut({ scope: 'local' }).catch(() => {});
    await Promise.race([asked, new Promise((r) => setTimeout(r, 3000))]);
  }
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith(SESSION_KEY)) window.localStorage.removeItem(key);
  }
}
