import {
  ErrorCode,
  fetchProducts,
  getAvailablePurchases,
  initConnection,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
} from 'expo-iap';
import type { Paid, Till } from './till';

/** Google Play. A product there has the same id as the kind of pack in our database. */
let open: Promise<unknown> | undefined;
const opened = (): Promise<unknown> => {
  open ??= initConnection();
  // Play may be updating, or the phone offline. Then the next time tries again.
  open.catch(() => (open = undefined));
  return open;
};

const paid = (p: Purchase): Paid | undefined =>
  p.purchaseState === 'purchased' && p.purchaseToken ? { key: p.productId, token: p.purchaseToken } : undefined;
const code = (e: unknown) => (e as { code?: string } | null)?.code;

export const till: Till = {
  async prices(keys) {
    await opened();
    const found = (await fetchProducts({ skus: keys, type: 'in-app' })) ?? [];
    return Object.fromEntries(found.map((p) => [p.id, p.displayPrice]));
  },

  async pay(key, buyer) {
    await opened();
    try {
      const got = await requestPurchase({
        // The account's own code means nothing to Google, and comes back to our server, so
        // the pack reaches the right player.
        request: { google: { skus: [key], obfuscatedAccountId: buyer } },
        type: 'in-app',
      });
      const all = Array.isArray(got) ? got : got ? [got] : [];
      const mine = all.map(paid).find((p) => p?.key === key);
      if (mine) return mine;
      return all.some((p) => p.purchaseState === 'pending') ? 'pending' : 'cancelled';
    } catch (e) {
      if (code(e) === ErrorCode.UserCancelled) return 'cancelled';
      if (code(e) === ErrorCode.Pending || code(e) === ErrorCode.DeferredPayment) return 'pending';
      if (code(e) === ErrorCode.AlreadyOwned) {
        // Paid for before and never handed over. This is the moment to do it.
        const mine = (await till.unclaimed()).find((p) => p.key === key);
        if (mine) return mine;
      }
      throw e;
    }
  },

  async unclaimed() {
    await opened();
    return (await getAvailablePurchases()).flatMap((p) => paid(p) ?? []);
  },

  onPaid(hear) {
    const sub = purchaseUpdatedListener((p) => {
      const mine = paid(p);
      if (mine) hear(mine);
    });
    return () => sub.remove();
  },
};
