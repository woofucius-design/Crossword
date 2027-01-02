/**
 * Selling puzzle packs: what the two functions beside this do, kept apart from Deno
 * so that it can be tested. Nobody is ever given a pack for coming back from the
 * payment page. Only Stripe's own signed message does that.
 */
export type Env = Record<string, string | undefined>;

/** Told apart from anything else sold through the same Stripe account. */
const APP = 'dexword';
const STRIPE = 'https://api.stripe.com/v1';

/** The server's own key. New projects hold theirs by name; the older kind goes away
 *  in 2027. */
function serverKey(env: Env): string {
  try {
    const named = JSON.parse(env.SUPABASE_SECRET_KEYS ?? '{}').default;
    if (typeof named === 'string') return named;
  } catch {
    // the older kind, then
  }
  return env.SUPABASE_SERVICE_ROLE_KEY ?? '';
}

/** The older keys are tokens and go in both places. The new ones are not. */
const keyHeaders = (key: string): Record<string, string> => ({
  apikey: key,
  ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
});

/** How an account is known to the stores. */
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function database<T>(env: Env, path: string, body?: object): Promise<T> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...keyHeaders(serverKey(env)), 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`database ${path.split('?')[0]}: ${res.status}`);
  return res.json();
}

/** Who a login token belongs to, according to the login server itself. */
export async function userOf(req: Request, env: Env): Promise<{ id: string; email?: string } | undefined> {
  const auth = req.headers.get('authorization') ?? '';
  if (!/^Bearer eyJ/.test(auth)) return undefined;
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: serverKey(env), Authorization: auth } });
  if (!res.ok) return undefined;
  const user = await res.json();
  return typeof user?.id === 'string' ? { id: user.id, email: user.email || undefined } : undefined;
}

async function stripe(env: Env, path: string, form: Record<string, string>, once?: string) {
  const res = await fetch(`${STRIPE}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      // Asking twice does it once.
      ...(once ? { 'Idempotency-Key': once } : {}),
    },
    body: new URLSearchParams(form).toString(),
  });
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(`stripe ${path}: ${body?.error?.code ?? res.status}`), { code: body?.error?.code });
  return body;
}

interface Pool {
  name: string;
  mix: Record<string, number>;
  price_cents: number;
  currency: string;
}

/** Starts a payment for one pack and says where to pay. The price is ours to say, so
 *  all the app sends is which pack. */
export async function buyPack(req: Request, env: Env): Promise<Response> {
  const site = (env.SITE_URL ?? '').replace(/\/$/, '');
  const headers = {
    'Access-Control-Allow-Origin': site ? new URL(site).origin : 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Content-Type': 'application/json',
  };
  const say = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return say({ error: 'post' }, 405);
  try {
    const user = await userOf(req, env);
    if (!user) return say({ error: 'login' }, 401);
    const key = (await req.json().catch(() => null))?.pool;
    if (typeof key !== 'string' || !/^[a-z]+$/.test(key)) return say({ error: 'pool' }, 400);
    const [pool] = await database<Pool[]>(env, `pack_pools?key=eq.${key}&on_sale=is.true&select=name,mix,price_cents,currency`);
    if (!pool) return say({ error: 'pool' }, 404);
    if ((await database<number>(env, 'rpc/packs_left', { p_user: user.id, p_pool: key })) < 1) {
      return say({ error: 'none left' }, 409);
    }
    const size = Object.values(pool.mix).reduce((a, b) => a + b, 0);
    const session = await stripe(env, 'checkout/sessions', {
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': pool.currency,
      'line_items[0][price_data][unit_amount]': String(pool.price_cents),
      'line_items[0][price_data][product_data][name]': `Dexword ${pool.name} pack`,
      'line_items[0][price_data][product_data][description]': `${size} crossword puzzles, yours to keep`,
      client_reference_id: user.id,
      ...(user.email ? { customer_email: user.email } : {}),
      'metadata[app]': APP,
      'metadata[user]': user.id,
      'metadata[pool]': key,
      success_url: `${site}/puzzles?bought=${key}`,
      cancel_url: `${site}/puzzles`,
      // Long enough to find a card, too short for the pool to run dry meanwhile.
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
    });
    return say({ url: session.url });
  } catch (e) {
    console.error('buy-pack', e instanceof Error ? e.message : e);
    return say({ error: 'server' }, 502);
  }
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The same time whatever the difference, so that a guess can't be improved. */
function same(a: string, b: string): boolean {
  let off = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) off |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return off === 0;
}

/** Whether Stripe sent this, and lately. Its header is `t=<seconds>,v1=<hmac>`, with a
 *  second v1 while a secret is being changed. */
export async function fromStripe(body: string, header: string | null, secret: string | undefined, now = Date.now()): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  if (!t || !(Math.abs(now / 1000 - Number(t)) <= 300)) return false;
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, bytes.encode(`${t}.${body}`)));
  return parts.some(([k, v]) => k === 'v1' && !!v && same(want, v));
}

/** Stripe telling us what happened to a payment. Anything but a 2xx and it tells us
 *  again later, so failing is safe and everything here can happen twice. */
export async function stripeWebhook(req: Request, env: Env): Promise<Response> {
  const body = await req.text();
  if (!(await fromStripe(body, req.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET))) {
    return new Response('not signed by Stripe', { status: 400 });
  }
  try {
    const { type, data } = JSON.parse(body);
    const o = data.object;
    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
      // Some ways of paying take days. A second message says when the money is in.
      if (o.metadata?.app !== APP || o.payment_status === 'unpaid') return new Response('nothing to do');
      const ref: string = o.payment_intent ?? o.id;
      const given = await database<string>(env, 'rpc/grant_pack', {
        p_user: o.metadata.user, p_pool: o.metadata.pool, p_provider: 'stripe', p_ref: ref,
        p_cents: o.amount_total ?? null, p_currency: o.currency ?? null,
      });
      // Two tabs bought the last pack, or the account is gone. Nobody pays for nothing.
      if (given === 'none left' && o.payment_intent) {
        await stripe(env, 'refunds', { payment_intent: ref }, `none-left-${ref}`).catch((e) => {
          if (e.code !== 'charge_already_refunded') throw e;
        });
      }
      return new Response(given);
    }
    // Money that went back takes the pack with it: a refund in full, or a dispute lost.
    if ((type === 'charge.refunded' && o.refunded === true) || (type === 'charge.dispute.closed' && o.status === 'lost')) {
      if (o.payment_intent) await database(env, 'rpc/revoke_pack', { p_provider: 'stripe', p_ref: o.payment_intent });
      return new Response('taken back');
    }
    return new Response('nothing to do');
  } catch (e) {
    console.error('stripe-webhook', e instanceof Error ? e.message : e);
    return new Response('try again', { status: 500 });
  }
}
