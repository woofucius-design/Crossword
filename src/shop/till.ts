/** A pack the phone's store has sold, and its name for that sale, which only our server can judge. */
export interface Paid {
  key: string;
  token: string;
}

/**
 * The phone store's own payments, which Apple and Google insist on for things sold inside an
 * app. The website pays another way, and has none.
 */
export interface Till {
  /** "Google Play" */
  name: string;
  /** The function of ours that checks its sales. */
  server: string;
  /** What to say while the money isn't in. */
  waiting: string;
  /** What to say when there was no pack left to give. */
  noneLeft: string;
  /** What each of these costs here, as the store writes it. One it doesn't sell is left out. */
  prices: (keys: string[]) => Promise<Record<string, string>>;
  /** Opens the store's payment sheet. `buyer` is the account the pack is for. */
  pay: (key: string, buyer: string) => Promise<Paid | 'pending' | 'cancelled'>;
  /** Paid for, but never handed over: the app closed, or the money took its time. */
  unclaimed: () => Promise<Paid[]>;
  /** Money that arrives later, while the app is open. */
  onPaid: (hear: (paid: Paid) => void) => () => void;
  /** Our server is finished with it. */
  settled: (paid: Paid) => Promise<void>;
}

export const till: Till | undefined = undefined as Till | undefined;
