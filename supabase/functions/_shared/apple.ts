/**
 * Packs bought in the iPhone app, as play.ts is for Android. The app names a transaction, and
 * Apple is asked what it is. Two things differ: Apple lets nobody but itself give money back,
 * and it tells us about refunds, at an address set in App Store Connect.
 */
import { signedPass, unsealed } from './jwt.ts';
import { database, userOf, UUID, type Env } from './shop.ts';

const BUNDLE = 'com.dexword.app';
const REAL = 'https://api.storekit.apple.com';
/** Where nobody pays: our own trials, TestFlight, and Apple's reviewers. */
const TRIAL = 'https://api.storekit-sandbox.apple.com';

/** What we use of Apple's JWSTransactionDecodedPayload. */
interface Bought {
  transactionId: string;
  bundleId?: string;
  productId?: string;
  /** The account the app named when the payment began. */
  appAccountToken?: string;
  /** Set once the money went back. */
  revocationDate?: number;
}

const say = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** What Apple knows of a transaction, and the name we file it under. Nothing if it isn't ours. */
async function look(env: Env, id: string): Promise<{ bought: Bought; ref: string } | undefined> {
  const { APPLE_ISSUER_ID: iss, APPLE_KEY_ID: kid, APPLE_PRIVATE_KEY: pem } = env;
  if (!iss || !kid || !pem) throw new Error('the APPLE_ keys are not set');
  const now = Math.floor(Date.now() / 1000);
  const pass = await signedPass('ES256', pem, { iss, iat: now, exp: now + 300, aud: 'appstoreconnect-v1', bid: BUNDLE }, kid);
  let trouble = 0;
  for (const host of [REAL, TRIAL]) {
    const res = await fetch(`${host}/inApps/v1/transactions/${id}`, { headers: { Authorization: `Bearer ${pass}` } });
    if (res.ok) {
      // Straight from Apple, so there is no need to check its seal as well.
      const bought = unsealed<Bought>((await res.json()).signedTransactionInfo);
      if (bought.bundleId !== BUNDLE) return undefined;
      return { bought, ref: host === REAL ? bought.transactionId : `trial ${bought.transactionId}` };
    }
    // Before the app is in the store, the real one turns everybody away.
    if (res.status !== 404 && res.status !== 400) trouble ||= res.status;
  }
  if (trouble) throw new Error(`apple transaction: ${trouble}`);
  return undefined;
}

/**
 * Hands over the pack a purchase paid for. Says `given`, `again` if it had been already,
 * `elsewhere` if it is another account's, `void` when there is nothing to hand over, or `none
 * left`. After that last one the app doesn't close the purchase, so the pack can still follow.
 */
export async function applePurchase(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return say({ error: 'post' }, 405);
  try {
    const user = await userOf(req, env);
    if (!user) return say({ error: 'login' }, 401);
    const { token } = (await req.json().catch(() => null)) ?? {};
    if (typeof token !== 'string' || !/^\d{1,30}$/.test(token)) return say({ error: 'token' }, 400);
    const found = await look(env, token);
    if (!found?.bought.productId) return say({ said: 'void' });
    const { bought, ref } = found;
    if (bought.revocationDate) {
      await database(env, 'rpc/revoke_pack', { p_provider: 'apple', p_ref: ref });
      return say({ said: 'void' });
    }
    // Whoever it was bought for, even if someone else is logged in on that phone by now.
    const named = bought.appAccountToken ?? '';
    const owner = UUID.test(named) ? named.toLowerCase() : user.id;
    const given = await database<string>(env, 'rpc/grant_pack', {
      p_user: owner, p_pool: bought.productId, p_provider: 'apple', p_ref: ref,
    });
    return say({ said: given === 'none left' || owner === user.id ? given : 'elsewhere' });
  } catch (e) {
    console.error('apple-purchase', e instanceof Error ? e.message : e);
    return say({ error: 'server' }, 502);
  }
}

/** What happens when Apple writes to us: packs whose money went back go back too. Anyone can
 *  write here, so the message only says which transaction to ask Apple about. */
export async function appleNotice(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return say({ error: 'post' }, 405);
  let id: unknown;
  try {
    const said = unsealed<{ data?: { signedTransactionInfo?: string } }>((await req.json()).signedPayload);
    id = said.data?.signedTransactionInfo && unsealed<Bought>(said.data.signedTransactionInfo).transactionId;
  } catch {
    return say({ error: 'message' }, 400);
  }
  // Nothing about a purchase, such as the test message from App Store Connect.
  if (typeof id !== 'string' || !/^\d{1,30}$/.test(id)) return say({ ok: true });
  try {
    const found = await look(env, id);
    if (found?.bought.revocationDate) await database(env, 'rpc/revoke_pack', { p_provider: 'apple', p_ref: found.ref });
    return say({ ok: true });
  } catch (e) {
    console.error('apple-notice', e instanceof Error ? e.message : e);
    return say({ error: 'server' }, 502); // Apple tries again later.
  }
}
