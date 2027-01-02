import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { useApp } from '@/stores/AppStore';
import { allGames, onGames, takeGames } from '@/data/savedGames';
import { rememberAge } from './age';
import { endSession, hasSession, loadClient } from './client';
import { accountsAvailable, SESSION_KEY } from './config';
import { canonical } from './progress';
import { syncProgress } from './sync';
import { clearStock } from '@/shop/stock';

export type SyncState = 'idle' | 'saving' | 'saved' | 'offline';

interface Account {
  /** `loading` until we know whether there is a session. */
  status: 'loading' | 'out' | 'in';
  email?: string;
  userId?: string;
  /** This browser holds progress from a different account, and the player has
   *  to say what should happen to it. Nothing is saved until they do. */
  conflict: boolean;
  resolve: (keep: boolean) => void;
  sync: SyncState;
  /** What went wrong coming back from Google, in the player's words. */
  loginError?: string;
  google: () => Promise<string | undefined>;
  sendCode: (email: string) => Promise<string | undefined>;
  verifyCode: (email: string, code: string) => Promise<string | undefined>;
  /** Saves, then clears this device. False when saving failed and `force`
   *  wasn't given, in which case nothing was cleared. */
  logOut: (force?: boolean) => Promise<boolean>;
  deleteAccount: () => Promise<string | undefined>;
  /** Proof of who is logged in, for asking the server. Kept fresh by the library. */
  token: () => Promise<string | undefined>;
}

const Context = createContext<Account | null>(null);

/** Quiet time after a change before saving, so a quiz is one save, not six. */
const SAVE_AFTER = 2000;

/** Listens to the browser. In the phone apps there is none, and nothing to hear. */
function onWindow<K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void): () => void {
  if (Platform.OS !== 'web') return () => {};
  window.addEventListener(type, fn);
  return () => window.removeEventListener(type, fn);
}

/** What Google sent back, if this page load is a return from there. */
function readReturn(): { failed: boolean; code: string | null } {
  if (Platform.OS !== 'web') return { failed: false, code: null };
  const here = new URL(window.location.href);
  if (!here.pathname.replace(/\/$/, '').endsWith('/account')) return { failed: false, code: null };
  const hash = new URLSearchParams(here.hash.slice(1));
  return {
    failed: here.searchParams.has('error') || hash.has('error'),
    code: here.searchParams.get('code'),
  };
}
const NOT_FINISHED = "Google login didn't finish. Try again, or use an email code instead.";

/** Plain words for the errors a player can do something about. */
function explain(error: { message: string; status?: number; code?: string }): string {
  if (error.status === 429) return 'Too many tries. Wait a minute, then try again.';
  if (error.code === 'otp_expired') return 'That code is wrong or has expired. Check it, or send a new one.';
  if (error.code === 'validation_failed' || error.code === 'email_address_invalid')
    return "That email address doesn't look right.";
  if (/fetch|network/i.test(error.message)) return "We couldn't connect. Check your internet and try again.";
  return 'Something went wrong on our side. Please try again.';
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const app = useApp();
  const { hydrated, owner, progress, mergeIn, adopt, disown, startOver, setOwned } = app;
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Account['status']>(
    // Not "out" until the session and the address have been looked at.
    accountsAvailable ? 'loading' : 'out',
  );
  const [sync, setSync] = useState<SyncState>('idle');
  const [loginError, setLoginError] = useState<string>();
  const client = useRef<SupabaseClient | null>(null);

  const connect = useCallback(async () => {
    if (client.current) return client.current;
    const c = await loadClient();
    if (!c) throw new Error('fetch: accounts are not set up');
    client.current = c;
    c.auth.onAuthStateChange((_event, session) => {
      if (client.current !== c) return; // logged out since
      setUser(session?.user ?? null);
      setStatus(session ? 'in' : 'out');
    });
    return c;
  }, []);

  // Coming back with a session, or from Google with a code to exchange.
  useEffect(() => {
    if (!accountsAvailable) return;
    void (async () => {
      if (await hasSession()) {
        // Already logged in, so nothing in the address matters.
        const session = await connect().then((c) => c.auth.getSession()).catch(() => undefined);
        if (!session?.data.session) setStatus('out');
        return;
      }
      const { failed, code } = readReturn();
      if (failed) setLoginError(NOT_FINISHED);
      if (!code) {
        setStatus('out');
        return;
      }
      try {
        // Only works with the secret this browser kept when it left for Google.
        const { error } = await (await connect()).auth.exchangeCodeForSession(code);
        if (error) throw error;
      } catch {
        setStatus('out');
        setLoginError(NOT_FINISHED);
      }
    })();
  }, [connect]);

  // So that Home can say welcome back after they log out, not hello.
  const { settings, updateSettings } = app;
  useEffect(() => {
    if (hydrated && status === 'in' && !settings.hadAccount) updateSettings({ hadAccount: true });
  }, [hydrated, status, settings.hadAccount, updateSettings]);

  // A guest's progress simply comes along. Another account's needs a decision:
  // it may be a sibling's, or the player's own under an old login.
  const userId = user?.id;
  const conflict = !!userId && hydrated && owner !== null && owner !== userId;
  const ownerNow = useRef(owner);
  ownerNow.current = owner;
  useEffect(() => {
    if (hydrated && userId && ownerNow.current === null) adopt(userId);
    // Only when someone logs in, never because `owner` became null: that is
    // what a logout looks like, here or in another tab.
  }, [hydrated, userId, adopt]);
  const resolve = useCallback(
    (keep: boolean) => {
      if (userId) adopt(userId, !keep);
    },
    [userId, adopt],
  );

  // ── Saving ──────────────────────────────────────────────────
  const latest = useRef(progress);
  latest.current = progress;
  const lastSaved = useRef('');
  const running = useRef<Promise<boolean>>(undefined);

  /** One save at a time. A call during a save waits, then saves again if
   *  anything changed meanwhile. */
  const save = useCallback(
    async (userId: string): Promise<boolean> => {
      while (running.current) await running.current;
      const run = (async () => {
        try {
          setSync('saving');
          const c = await connect();
          const { games, ...merged } = await syncProgress(c, userId, { ...latest.current, games: await allGames() });
          // Logged out while it was under way: this isn't theirs to put here any more.
          if (ownerNow.current !== userId) return true;
          lastSaved.current = canonical(merged);
          mergeIn(userId, merged);
          await takeGames(games ?? {});
          setSync('saved');
          return true;
        } catch {
          setSync('offline');
          return false;
        }
      })();
      running.current = run;
      const ok = await run;
      running.current = undefined;
      return ok;
    },
    [connect, mergeIn],
  );

  const active = hydrated && userId && owner === userId ? userId : undefined;
  const firstSave = useRef<string>(undefined);
  useEffect(() => {
    if (!active) return;
    const first = firstSave.current !== active;
    if (!first && canonical(progress) === lastSaved.current) return;
    const id = setTimeout(
      () => {
        firstSave.current = active;
        void save(active);
      },
      first ? 0 : SAVE_AFTER,
    );
    return () => clearTimeout(id);
  }, [active, progress, save]);

  // Pick up the other device's work on return, and retry once back online.
  useEffect(() => {
    if (!active) return;
    const again = () => void save(active);
    // On the way out too, with a puzzle as far as they got.
    const sub = AppState.addEventListener('change', (s) => s !== 'inactive' && again());
    const stop = onGames((ids) => ids.length === 0 && again());
    const offline = onWindow('online', again);
    return () => {
      sub.remove();
      stop();
      offline();
    };
  }, [active, save]);

  // ── Actions ─────────────────────────────────────────────────
  const attempt = useCallback(
    async (
      run: (c: SupabaseClient) => Promise<{ error: Parameters<typeof explain>[0] | null }>,
    ): Promise<string | undefined> => {
      setLoginError(undefined);
      try {
        const { error } = await run(await connect());
        return error ? explain(error) : undefined;
      } catch (e) {
        return explain(e instanceof Error ? e : { message: '' });
      }
    },
    [connect],
  );

  const google = useCallback(
    () =>
      attempt((c) =>
        c.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}/account`,
            // Lets someone on a school account choose a personal one.
            queryParams: { prompt: 'select_account' },
          },
        }),
      ),
    [attempt],
  );
  const sendCode = useCallback(
    (email: string) => attempt((c) => c.auth.signInWithOtp({ email })),
    [attempt],
  );
  const verifyCode = useCallback(
    (email: string, token: string) =>
      attempt((c) => c.auth.verifyOtp({ email, token, type: 'email' })),
    [attempt],
  );

  /** Logged out as far as this tab is concerned, at once. The promise is for
   *  the clean-up behind it, which may have to wait for the network. */
  const forget = useCallback((): Promise<void> => {
    client.current = null;
    setUser(null);
    setStatus('out');
    setSync('idle');
    firstSave.current = undefined;
    lastSaved.current = '';
    // Bought packs are the account's, not this browser's.
    setOwned([]);
    void clearStock();
    return endSession();
  }, [setOwned]);

  const logOut = useCallback(
    async (force = false) => {
      if (active && !force && !(await save(active))) return false;
      const ended = forget();
      // Progress still waiting for a decision isn't this account's to clear.
      if (!conflict) startOver();
      // The next person at a shared computer answers for themselves.
      rememberAge('unknown');
      await ended;
      return true;
    },
    [active, conflict, save, forget, startOver],
  );

  const deleteAccount = useCallback(async () => {
    const failed = await attempt(async (c) => c.rpc('delete_own_account'));
    if (failed) return failed;
    const ended = forget();
    if (!conflict) disown();
    // There is nothing to log back in to.
    updateSettings({ hadAccount: false });
    await ended;
    return undefined;
  }, [attempt, conflict, forget, disown, updateSettings]);

  const token = useCallback(async () => {
    if (!user) return undefined;
    const { data } = await (await connect()).auth.getSession();
    return data.session?.access_token;
  }, [user, connect]);

  // Another tab logged in or out. The library only tells tabs that have
  // already loaded it, and says nothing when a session is simply removed.
  useEffect(() => {
    if (!accountsAvailable) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SESSION_KEY) return;
      if (e.newValue === null) void forget();
      else if (!client.current) void connect().then((c) => c.auth.getSession()).catch(() => {});
    };
    return onWindow('storage', onStorage);
  }, [connect, forget]);

  const value = useMemo<Account>(
    () => ({
      status, email: user?.email, userId: user?.id, conflict, resolve, sync, loginError, google, sendCode, verifyCode, logOut,
      deleteAccount, token,
    }),
    [status, user, conflict, resolve, sync, loginError, google, sendCode, verifyCode, logOut, deleteAccount, token],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccount(): Account {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useAccount must be used within AccountProvider');
  return ctx;
}
