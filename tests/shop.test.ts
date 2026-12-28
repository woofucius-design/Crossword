import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import type { BoughtPuzzle } from '@/data/corpus';
import { getPuzzle, isBought, isTaught, openableId, stockWith } from '@/data/puzzles';
import { buyPack, fromStripe, stripeWebhook, type Env } from '../supabase/functions/_shared/shop';

const env: Env = {
  SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', SITE_URL: 'https://play.test/Crossword/',
  STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x',
};
interface Call { url: string; method: string; headers: Record<string, string>; body: string }
let calls: Call[] = [];
/** What each address answers: [status, body]. */
let answers: Record<string, [number, unknown]> = {};
const real = globalThis.fetch;
beforeEach(() => {
  calls = [];
  answers = {
    '/auth/v1/user': [200, { id: 'user-a', email: 'a@x.test' }],
    '/rest/v1/pack_pools': [200, [{ name: 'Medium', mix: { 9: 2, 11: 8, 15: 2 }, price_cents: 299, currency: 'usd' }]],
    '/rest/v1/rpc/packs_left': [200, 3],
    '/v1/checkout/sessions': [200, { url: 'https://pay.test/1' }],
    '/rest/v1/rpc/grant_pack': [200, 'given'],
    '/rest/v1/rpc/revoke_pack': [200, true],
    '/v1/refunds': [200, { id: 're_1' }],
  };
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: String(init.body ?? '') });
    const [status, body] = answers[new URL(url).pathname] ?? [404, {}];
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = real;
});
const called = (part: string) => calls.filter((c) => c.url.includes(part));
const quiet = async <T>(run: () => Promise<T>) => {
  const was = console.error;
  console.error = () => {};
  try { return await run(); } finally { console.error = was; }
};

const buy = (body: unknown, auth: string | null = 'Bearer eyJhbGciOi.x.y') =>
  buyPack(new Request('https://f.test', { method: 'POST', body: JSON.stringify(body), headers: auth ? { authorization: auth } : {} }), env);

test('buying starts a payment at our price, whatever the app sends', async () => {
  const res = await buy({ pool: 'medium', price_cents: 1, user: 'user-b' });
  assert.deepEqual([res.status, await res.json()], [200, { url: 'https://pay.test/1' }]);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://play.test');
  const form = new URLSearchParams(called('checkout/sessions')[0].body);
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '299');
  assert.deepEqual(['app', 'user', 'pool'].map((k) => form.get(`metadata[${k}]`)), ['dexword', 'user-a', 'medium']);
  assert.equal(form.get('success_url'), 'https://play.test/Crossword/puzzles?bought=medium');
  const minutes = (Number(form.get('expires_at')) - Date.now() / 1000) / 60;
  assert.ok(minutes > 30 && minutes < 32, 'Stripe takes no less than half an hour');
  // The new kind of server key isn't a token, and must not be sent as one.
  const db = called('packs_left')[0].headers;
  assert.deepEqual([db.apikey, db.Authorization], ['sb_secret_x', undefined]);
});

test('nobody is sent to pay without a login, for a pack not on sale, or for one we cannot fill', async () => {
  assert.equal((await buy({ pool: 'medium' }, null)).status, 401);
  assert.equal((await buy({ pool: 'medium' }, 'Bearer sb_publishable_x')).status, 401);
  answers['/auth/v1/user'] = [403, {}];
  assert.equal((await buy({ pool: 'medium' })).status, 401);
  answers['/auth/v1/user'] = [200, { id: 'user-a' }];
  for (const pool of [undefined, 5, 'medium&on_sale=is.false', '../x']) assert.equal((await buy({ pool })).status, 400);
  answers['/rest/v1/pack_pools'] = [200, []];
  assert.equal((await buy({ pool: 'easy' })).status, 404);
  answers['/rest/v1/pack_pools'] = [200, [{ name: 'Medium', mix: { 9: 2 }, price_cents: 299, currency: 'usd' }]];
  answers['/rest/v1/rpc/packs_left'] = [200, 0];
  assert.deepEqual(await (await buy({ pool: 'medium' })).json(), { error: 'none left' });
  assert.equal(called('checkout/sessions').length, 0);
  answers['/rest/v1/rpc/packs_left'] = [500, {}];
  assert.equal((await quiet(() => buy({ pool: 'medium' }))).status, 502);
});

const sign = (body: string, t = Math.floor(Date.now() / 1000), secret = 'whsec_x') =>
  `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const tell = (type: string, object: object, header?: (body: string) => string) => {
  const body = JSON.stringify({ type, data: { object } });
  return stripeWebhook(new Request('https://f.test', { method: 'POST', body, headers: { 'stripe-signature': (header ?? sign)(body) } }), env);
};
const paid = {
  id: 'cs_1', payment_intent: 'pi_1', payment_status: 'paid', amount_total: 299, currency: 'usd',
  metadata: { app: 'dexword', user: 'user-a', pool: 'medium' },
};

test("only Stripe's own, recent word counts", async () => {
  const now = Math.floor(Date.now() / 1000);
  for (const bad of [(b: string) => sign(b, now, 'whsec_y'), (b: string) => sign(b, now - 301), () => sign('{}'), () => '', () => 't=,v1=', () => `t=${now}`]) {
    assert.equal((await tell('checkout.session.completed', paid, bad)).status, 400);
  }
  assert.equal(calls.length, 0);
  assert.ok(await fromStripe('x', `${sign('x', now, 'old')},${sign('x', now).split(',')[1]}`, 'whsec_x'), 'while a secret is being changed there are two');
  assert.ok(!(await fromStripe('x', sign('x', now, ''), '')), 'an unset secret lets nobody in');
});

test('a payment hands over a pack, once the money is in', async () => {
  assert.equal(await (await tell('checkout.session.completed', paid)).text(), 'given');
  assert.deepEqual(JSON.parse(called('grant_pack')[0].body), {
    p_user: 'user-a', p_pool: 'medium', p_provider: 'stripe', p_ref: 'pi_1', p_cents: 299, p_currency: 'usd',
  });
  calls = [];
  await tell('checkout.session.completed', { ...paid, payment_status: 'unpaid' });
  await tell('checkout.session.completed', { ...paid, metadata: {} });
  await tell('checkout.session.expired', paid);
  assert.equal(calls.length, 0, 'not paid yet, not ours, or not a payment');
  await tell('checkout.session.async_payment_succeeded', paid);
  assert.equal(called('grant_pack').length, 1);
  answers['/rest/v1/rpc/grant_pack'] = [500, {}];
  assert.equal((await quiet(() => tell('checkout.session.completed', paid))).status, 500, 'so that Stripe tries again');
});

test('money for a pack we cannot fill goes back', async () => {
  answers['/rest/v1/rpc/grant_pack'] = [200, 'none left'];
  assert.equal((await tell('checkout.session.completed', paid)).status, 200);
  assert.deepEqual([called('refunds')[0].body, called('refunds')[0].headers['Idempotency-Key']], ['payment_intent=pi_1', 'none-left-pi_1']);
  answers['/v1/refunds'] = [400, { error: { code: 'charge_already_refunded' } }];
  assert.equal((await tell('checkout.session.completed', paid)).status, 200);
  answers['/v1/refunds'] = [500, {}];
  assert.equal((await quiet(() => tell('checkout.session.completed', paid))).status, 500);
});

test('money that went back takes the pack with it', async () => {
  await tell('charge.refunded', { payment_intent: 'pi_1', refunded: false });
  await tell('charge.dispute.closed', { payment_intent: 'pi_1', status: 'won' });
  assert.equal(calls.length, 0, 'not for part of it, nor a dispute we won');
  await tell('charge.refunded', { payment_intent: 'pi_1', refunded: true });
  await tell('charge.dispute.closed', { payment_intent: 'pi_1', status: 'lost' });
  assert.deepEqual(called('revoke_pack').map((c) => JSON.parse(c.body).p_ref), ['pi_1', 'pi_1']);
});

test('a bought puzzle plays like any other, and is gone when it is taken away', () => {
  const g = 'CATAPETAR';
  const one: BoughtPuzzle = {
    level: 'Medium', number: 5, puzzle: { g, f: ['CAT'], d: 2 },
    words: { clues: { CAT: 'Pet', APE: 'Copy', TAR: 'Sticky stuff', ZZCA: 'x' }, sat: { APE: ['to copy', 'Mimic'] }, levels: { APE: 3 }, arcane: ['APE'] },
  };
  assert.ok(!isBought('medium-7') && getPuzzle('medium-7').id !== 'medium-7');
  stockWith({ 'medium-7': one, 'hard-1': { ...one, level: 'Hard', words: { clues: { CAT: 'Pet' }, sat: {}, arcane: ['CAT'] } } });
  const p = getPuzzle('medium-7');
  assert.deepEqual([p.id, p.kind, p.name, p.difficulty], ['medium-7', 'pool', 'Medium 3×3 #5', 'Medium']);
  assert.equal(p.words.find((w) => w.answer === 'APE')?.vocab, 'APE');
  assert.ok(isTaught('APE'));
  assert.deepEqual(openableId('medium-7', []), { id: 'medium-7', expired: false });
  stockWith({});
  assert.ok(!isBought('medium-7') && !isTaught('APE'));
  assert.notEqual(openableId('medium-7', []).id, 'medium-7', 'nor does a link open it for someone else');
});
