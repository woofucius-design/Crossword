import { Platform } from 'react-native';
import { accountConfig, accountsAvailable } from '@/account/config';

/**
 * Whether there can be packs here. Only where there are accounts, since a pack belongs to one.
 */
const shop = process.env.EXPO_PUBLIC_SHOP;
/** `gift` where packs are only given away, or were bought elsewhere. `on` where they are sold:
 *  through Stripe on the website and Google Play on Android. iPhones have no way to pay yet. */
export const shopAvailable = accountsAvailable && (shop === 'on' || shop === 'gift');
export const selling = shopAvailable && shop === 'on' && Platform.OS !== 'ios';

const TIMEOUT = 15_000;

/** Asks the server something, as this player or as a visitor. */
async function ask<T>(path: string, body: object, token?: string): Promise<T> {
  const { url, key } = accountConfig!;
  const stop = new AbortController();
  const id = setTimeout(() => stop.abort(), TIMEOUT);
  // The older public keys are tokens as well. The new ones go in `apikey` alone.
  const bearer = token ?? (key.startsWith('eyJ') ? key : undefined);
  try {
    const res = await fetch(`${url}/${path}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      body: JSON.stringify(body),
      signal: stop.signal,
    });
    const said = await res.json();
    if (!res.ok) throw new Error(typeof said?.error === 'string' ? said.error : String(res.status));
    return said as T;
  } finally {
    clearTimeout(id);
  }
}

export const database = <T>(fn: string, args: object = {}, token?: string) => ask<T>(`rest/v1/rpc/${fn}`, args, token);
export const server = <T>(fn: string, body: object, token: string) => ask<T>(`functions/v1/${fn}`, body, token);
