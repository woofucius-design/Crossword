/** A pack Google has sold, and its proof of that, which only our server can judge. */
export interface Paid {
  key: string;
  token: string;
}

/**
 * The phone store's own payments, which it insists on for things sold inside an app. The
 * website pays another way, and iPhones can't buy yet, so neither has one.
 */
export interface Till {
  /** What each of these costs here, as the store writes it. One it doesn't sell is left out. */
  prices: (keys: string[]) => Promise<Record<string, string>>;
  /** Opens the store's payment sheet. `buyer` is the account the pack is for. */
  pay: (key: string, buyer: string) => Promise<Paid | 'pending' | 'cancelled'>;
  /** Paid for, but never handed over: the app closed, or the money took its time. */
  unclaimed: () => Promise<Paid[]>;
  /** Money that arrives later, while the app is open. */
  onPaid: (hear: (paid: Paid) => void) => () => void;
}

export const till: Till | undefined = undefined as Till | undefined;
