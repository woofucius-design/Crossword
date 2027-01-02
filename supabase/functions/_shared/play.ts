/**
 * Packs bought in the Android app. Google Play takes the money and gives the app a token for
 * the purchase. The app sends it here, and nothing it says is believed: Google is asked what
 * the token is worth. A pack sold on the website goes through shop.ts and ends up the same.
 */
import { signedPass } from './jwt.ts';
import { database, userOf, UUID, type Env } from './shop.ts';

const PACKAGE = 'com.dexword.app';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`;
const LOGIN = 'https://oauth2.googleapis.com/token';

let pass: { for: string; token: string; until: number } | undefined;

/** Google's pass for our own server, good for an hour. PLAY_SERVICE_ACCOUNT is the whole
 *  key file of a service account that may look at orders in Play Console. */
async function googleToken(env: Env, now = Date.now()): Promise<string> {
  const { client_email, private_key } = JSON.parse(env.PLAY_SERVICE_ACCOUNT ?? '{}');
  if (!client_email || !private_key) throw new Error('PLAY_SERVICE_ACCOUNT is not set');
  if (pass?.for === client_email && pass!.until > now) return pass!.token;
  const at = Math.floor(now / 1000);
  const signed = await signedPass('RS256', private_key, {
    iss: client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: LOGIN, iat: at, exp: at + 3600,
  });
  const res = await fetch(LOGIN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signed }).toString(),
  });
  if (!res.ok) throw new Error(`google login: ${res.status}`);
  const said = await res.json();
  pass = { for: client_email, token: said.access_token, until: now + (Number(said.expires_in) - 300) * 1000 };
  return pass.token;
}

const google = async (env: Env, path: string, method = 'GET'): Promise<Response> =>
  fetch(`${API}/${path}`, { method, headers: { Authorization: `Bearer ${await googleToken(env)}` } });

/** What we use of Google's ProductPurchase. */
interface Purchase {
  /** 0 paid, 1 cancelled or refunded, 2 not paid yet. */
  purchaseState?: number;
  /** 1 once it is used up, and the same pack can be bought again. */
  consumptionState?: number;
  orderId?: string;
  /** The account the app named when the payment began. */
  obfuscatedExternalAccountId?: string;
}

/** Packs whose money went back go back too: a refund in Play Console, by Google or through
 *  the bank. Google keeps a list of the last 30 days, which is read whenever a pack is sold. */
async function takeBack(env: Env): Promise<void> {
  const res = await google(env, 'purchases/voidedpurchases?maxResults=100');
  if (!res.ok) throw new Error(`google voided: ${res.status}`);
  const list: { purchaseToken?: string }[] = (await res.json()).voidedPurchases ?? [];
  for (const { purchaseToken } of list) {
    if (purchaseToken) await database(env, 'rpc/revoke_pack', { p_provider: 'play', p_ref: purchaseToken });
  }
}

/**
 * Hands over the pack a purchase paid for. Says what became of it: `given`, `again` if it had
 * been already, `pending` while Google waits for the money, `none left` when it was refunded
 * instead, `elsewhere` if it is another account's, or `void`. The app asks again until it hears one of these, so every step here can
 * happen twice.
 */
export async function playPurchase(req: Request, env: Env): Promise<Response> {
  const say = (body: object, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return say({ error: 'post' }, 405);
  try {
    const user = await userOf(req, env);
    if (!user) return say({ error: 'login' }, 401);
    const { pool, token } = (await req.json().catch(() => null)) ?? {};
    if (typeof pool !== 'string' || !/^[a-z]+$/.test(pool)) return say({ error: 'pool' }, 400);
    if (typeof token !== 'string' || !/^[\w.-]{20,1000}$/.test(token)) return say({ error: 'token' }, 400);

    const at = `purchases/products/${pool}/tokens/${token}`;
    const res = await google(env, at);
    // Made up, for another pack or app, or so old that Google has forgotten it.
    if (res.status === 400 || res.status === 404 || res.status === 410) return say({ said: 'void' });
    if (!res.ok) throw new Error(`google purchase: ${res.status}`);
    const bought: Purchase = await res.json();
    if (bought.purchaseState === 2) return say({ said: 'pending' });
    if (bought.purchaseState !== 0) return say({ said: 'void' });

    // Whoever it was bought for, even if someone else is logged in on that phone by now.
    const named = bought.obfuscatedExternalAccountId ?? '';
    const owner = UUID.test(named) ? named : user.id;
    const given = await database<string>(env, 'rpc/grant_pack', {
      p_user: owner, p_pool: pool, p_provider: 'play', p_ref: token,
    });
    if (given === 'none left') {
      // Nothing left to fill it with, or the account is gone. Nobody pays for nothing.
      if (bought.orderId) {
        const back = await google(env, `orders/${encodeURIComponent(bought.orderId)}:refund?revoke=true`, 'POST');
        if (!back.ok) throw new Error(`google refund: ${back.status}`);
      }
      return say({ said: given });
    }
    // Until it is used up Google won't sell them another, and after three days it gives the
    // money back. The pack is theirs by now, so if this fails it is tried again next time.
    if (bought.consumptionState !== 1) {
      const used = await google(env, `${at}:consume`, 'POST');
      if (!used.ok) console.error('play-purchase consume', used.status);
    }
    await takeBack(env).catch((e) => console.error('play-purchase', e instanceof Error ? e.message : e));
    return say({ said: owner === user.id ? given : 'elsewhere' });
  } catch (e) {
    console.error('play-purchase', e instanceof Error ? e.message : e);
    return say({ error: 'server' }, 502);
  }
}
