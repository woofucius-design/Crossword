import { finishTransaction, getPendingTransactionsIOS } from 'expo-iap';
import { storeTill } from './storeTill';

/** The App Store. It mentions a purchase again at every start until the app says it is done,
 *  which is only once the pack was handed over. */
export const till = storeTill({
  name: 'the App Store',
  server: 'apple-purchase',
  // No answer is a child's purchase, waiting for a parent to say yes.
  waiting: "Apple is waiting for your payment, or for a parent to approve it. Your pack will show up here after that.",
  noneLeft: "We've run out of puzzles for this pack. You'll get it once there are new ones, or you can ask Apple for a refund at reportaproblem.apple.com.",
  ask: (key, buyer) => ({ apple: { sku: key, appAccountToken: buyer } }),
  token: (p) => ('transactionId' in p ? p.transactionId : undefined),
  unfinished: () => getPendingTransactionsIOS(),
  finish: (purchase) => finishTransaction({ purchase, isConsumable: true }),
  nothing: 'pending',
});
