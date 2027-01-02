import { getAvailablePurchases } from 'expo-iap';
import { storeTill } from './storeTill';

/** Google Play. Our server uses a purchase up, so there is nothing left to do here. */
export const till = storeTill({
  name: 'Google Play',
  server: 'play-purchase',
  waiting: "Google is waiting for your payment. Your pack will show up here once it's in.",
  noneLeft: "We couldn't fill this pack, so you're getting your money back.",
  ask: (key, buyer) => ({ google: { skus: [key], obfuscatedAccountId: buyer } }),
  token: (p) => p.purchaseToken,
  unfinished: () => getAvailablePurchases(),
  nothing: 'cancelled',
});
