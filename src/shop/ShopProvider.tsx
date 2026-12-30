import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount } from '@/account/AccountProvider';
import { useApp } from '@/stores/AppStore';
import type { BoughtPuzzle } from '@/data/corpus';
import { database, server, shopAvailable } from './config';
import { restock, type OwnedPack } from './stock';

/** One kind of pack for sale. */
export interface Shelf {
  key: string;
  name: string;
  mix: Record<string, number>;
  cents: number;
  currency: string;
  /** How many more this player could get. */
  left: number;
  /** Whether it is sold. One that isn't may still be a gift. */
  sale?: boolean;
  /** `open` while this could be their free pack, `taken` on the one that is. */
  gift?: 'open' | 'taken' | null;
}

interface Shop {
  shelves: Shelf[];
  /** Fetches what is for sale. Not done before someone looks. */
  look: () => void;
  /** Goes to the payment page. Resolves to what went wrong, if something did. */
  buy: (key: string) => Promise<string | undefined>;
  /** Takes the one free pack, of this kind. Resolves to what went wrong, if something did. */
  claim: (key: string) => Promise<string | undefined>;
  /** Back from paying: `waiting` for the pack, it is `late`, or here it is. */
  arriving?: 'waiting' | 'late' | OwnedPack;
  /** Watches for a pack that was just paid for. */
  expect: (key: string) => void;
}

const Context = createContext<Shop>({ shelves: [], look: () => {}, buy: async () => undefined, claim: async () => undefined, expect: () => {} });

/** Stripe usually tells the server within a second or two. */
const TRIES = 15;
const EVERY = 2000;

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const { status, token } = useAccount();
  const { hydrated, setOwned } = useApp();
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [arriving, setArriving] = useState<Shop['arriving']>();
  const ready = shopAvailable && hydrated && status === 'in';

  /** Packs and their puzzles, from the server. */
  const refresh = useCallback(async (): Promise<OwnedPack[]> => {
    const t = await token();
    if (!t) return [];
    const packs = await database<OwnedPack[]>('my_packs', {}, t);
    setOwned(await restock(packs, (ids) => database<Record<string, BoughtPuzzle>>('my_pack_puzzles', { p_ids: ids }, t)));
    return packs;
  }, [token, setOwned]);
  useEffect(() => {
    // Offline is fine: what was bought before is on the device.
    if (ready) void refresh().catch(() => {});
  }, [ready, refresh]);

  const look = useCallback(() => {
    if (!shopAvailable || status === 'loading') return;
    void token()
      .then((t) => database<Shelf[]>('pack_shop', {}, t))
      .then(setShelves)
      .catch(() => {});
  }, [status, token]);

  const buy = useCallback(
    async (key: string) => {
      try {
        const t = await token();
        if (!t) return 'Please log in again first.';
        const { url } = await server<{ url: string }>('buy-pack', { pool: key }, t);
        window.location.assign(url);
        return undefined;
      } catch (e) {
        const said = e instanceof Error ? e.message : '';
        if (said === 'none left') return "You've had every puzzle we can fill this pack with. More are on the way.";
        if (said === 'login') return 'Please log in again first.';
        return "We couldn't open the payment page. Nothing was charged. Please try again.";
      }
    },
    [token],
  );

  const claim = useCallback(
    async (key: string) => {
      try {
        const t = await token();
        if (!t) return 'Please log in again first.';
        const said = await database<string>('claim_gift_pack', { p_pool: key }, t);
        if (said === 'none left') return "We've run out of puzzles for this one. More are on the way.";
        if (said === 'off') return 'This gift is over.';
        if (said === 'taken') {
          // On another device, most likely.
          await refresh();
          look();
          return "You've already chosen your free pack. It's in the list below.";
        }
        // Also after 'again': another device may have taken it, and it belongs here too.
        await refresh();
        setShelves((all) => all.map((s) => ({ ...s, gift: s.key === key ? ('taken' as const) : null })));
        look();
        return undefined;
      } catch {
        return "We couldn't reach the server. Please try again.";
      }
    },
    [token, refresh, look],
  );

  const [expected, setExpected] = useState<string>();
  const expect = useCallback((key: string) => setExpected(key), []);
  const watching = useRef(false);
  useEffect(() => {
    if (!expected || !ready || watching.current) return;
    watching.current = true;
    setArriving('waiting');
    let live = true;
    void (async () => {
      // Paid for in the last while. A pack of this kind from last week isn't it.
      const since = Date.now() - 45 * 60_000;
      for (let i = 0; i < TRIES && live; i++) {
        const packs = await refresh().catch((): OwnedPack[] => []);
        const pack = packs.findLast((p) => p.pool === expected && Date.parse(p.at) > since);
        if (pack) {
          setArriving(pack);
          look();
          break;
        }
        if (i === TRIES - 1) setArriving('late');
        await new Promise((r) => setTimeout(r, EVERY));
      }
      watching.current = false;
      setExpected(undefined);
    })();
    return () => {
      live = false;
    };
    // Not again for a new `look` or `refresh` while it is under way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expected, ready]);

  const value = useMemo(() => ({ shelves, look, buy, claim, arriving, expect }), [shelves, look, buy, claim, arriving, expect]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useShop = () => useContext(Context);

/** "$2.99" */
export const price = (s: Pick<Shelf, 'cents' | 'currency'>): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: s.currency }).format(s.cents / 100);
