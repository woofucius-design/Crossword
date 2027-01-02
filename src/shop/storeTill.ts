import {
  ErrorCode,
  fetchProducts,
  initConnection,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
  type RequestPurchasePropsByPlatforms,
} from 'expo-iap';
import type { Paid, Till } from './till';

/** What the two stores do differently. */
interface Ways extends Pick<Till, 'name' | 'server' | 'waiting' | 'noneLeft'> {
  /** How to ask for a pack, for this account. The account's code means nothing to the store,
   *  and comes back to our server, so the pack reaches the right player. */
  ask: (key: string, buyer: string) => RequestPurchasePropsByPlatforms;
  /** What our server calls the sale by. */
  token: (p: Purchase) => string | null | undefined;
  unfinished: () => Promise<Purchase[]>;
  /** What is left to do in the app once our server is finished. */
  finish?: (p: Purchase) => Promise<void>;
  /** What no answer means. */
  nothing: 'pending' | 'cancelled';
}

/** A product in the store has the same id as the kind of pack in our database. */
export function storeTill(ways: Ways): Till {
  let open: Promise<unknown> | undefined;
  const opened = (): Promise<unknown> => {
    open ??= initConnection();
    // The store may be updating, or the phone offline. Then the next time tries again.
    open.catch(() => (open = undefined));
    return open;
  };
  const seen = new Map<string, Purchase>();
  const paid = (p: Purchase): Paid | undefined => {
    const token = ways.token(p);
    if (p.purchaseState !== 'purchased' || !token) return undefined;
    seen.set(token, p);
    return { key: p.productId, token };
  };
  const code = (e: unknown) => (e as { code?: string } | null)?.code;
  const unclaimed = async () => {
    await opened();
    return (await ways.unfinished()).flatMap((p) => paid(p) ?? []);
  };

  return {
    name: ways.name,
    server: ways.server,
    waiting: ways.waiting,
    noneLeft: ways.noneLeft,
    unclaimed,

    async prices(keys) {
      await opened();
      const found = (await fetchProducts({ skus: keys, type: 'in-app' })) ?? [];
      return Object.fromEntries(found.map((p) => [p.id, p.displayPrice]));
    },

    async pay(key, buyer) {
      await opened();
      try {
        const got = await requestPurchase({ request: ways.ask(key, buyer), type: 'in-app' });
        const all = Array.isArray(got) ? got : got ? [got] : [];
        const mine = all.map(paid).find((p) => p?.key === key);
        if (mine) return mine;
        return all.some((p) => p.purchaseState === 'pending') ? 'pending' : ways.nothing;
      } catch (e) {
        if (code(e) === ErrorCode.UserCancelled) return 'cancelled';
        if (code(e) === ErrorCode.Pending || code(e) === ErrorCode.DeferredPayment) return 'pending';
        if (code(e) === ErrorCode.AlreadyOwned) {
          // Paid for before and never handed over. This is the moment to do it.
          const mine = (await unclaimed()).find((p) => p.key === key);
          if (mine) return mine;
        }
        throw e;
      }
    },

    onPaid(hear) {
      const sub = purchaseUpdatedListener((p) => {
        const mine = paid(p);
        if (mine) hear(mine);
      });
      return () => sub.remove();
    },

    async settled({ token }) {
      const p = seen.get(token);
      if (p) await ways.finish?.(p);
    },
  };
}
