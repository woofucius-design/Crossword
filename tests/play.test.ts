import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { playPurchase } from '../supabase/functions/_shared/play';
import type { Env } from '../supabase/functions/_shared/shop';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env: Env = {
  SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}',
  PLAY_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'robot@play.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
};
const ANNA = '11111111-1111-4111-8111-111111111111';
const BEN = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'abcdefghij.klmnopqrst-uvw_xyz';
const APP = '/androidpublisher/v3/applications/com.dexword.app';
const BUY = `${APP}/purchases/products/easypack/tokens/${TOKEN}`;

interface Call { path: string; method: string; headers: Record<string, string>; body: string }
let calls: Call[] = [];
let answers: Record<string, [number, unknown]> = {};
const real = globalThis.fetch;
beforeEach(() => {
  calls = [];
  answers = {
    '/auth/v1/user': [200, { id: ANNA }],
    '/token': [200, { access_token: 'pass', expires_in: 3600 }],
    [BUY]: [200, { purchaseState: 0, consumptionState: 0, orderId: 'GPA.1-2', obfuscatedExternalAccountId: ANNA }],
    [`${BUY}:consume`]: [204, null],
    [`${APP}/purchases/voidedpurchases`]: [200, {}],
    [`${APP}/orders/GPA.1-2:refund`]: [204, null],
    '/rest/v1/rpc/grant_pack': [200, 'given'],
    '/rest/v1/rpc/revoke_pack': [200, true],
  };
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const path = decodeURIComponent(new URL(url).pathname);
    calls.push({ path, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: String(init.body ?? '') });
    const [status, body] = answers[path] ?? [404, {}];
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = real;
});
const called = (end: string) => calls.filter((c) => c.path.endsWith(end));
const quiet = async <T>(run: () => Promise<T>) => {
  const was = console.error;
  console.error = () => {};
  try { return await run(); } finally { console.error = was; }
};
const send = async (body: unknown = { pool: 'easypack', token: TOKEN }, auth = 'Bearer eyJhbGciOi.x.y', e: Env = env) => {
  const res = await playPurchase(new Request('https://f.test', { method: 'POST', body: JSON.stringify(body), headers: { authorization: auth } }), e);
  return [res.status, await res.json()] as const;
};

test('a paid purchase hands over one pack, then is used up', async () => {
  assert.deepEqual(await send(), [200, { said: 'given' }]);
  // Google is asked with a pass it can check: our robot, signed with its key.
  const jwt = new URLSearchParams(called('/token')[0].body).get('assertion')!;
  const [head, claim, sig] = jwt.split('.');
  assert.ok(createVerify('RSA-SHA256').update(`${head}.${claim}`).verify(publicKey, sig, 'base64url'));
  const said = JSON.parse(Buffer.from(claim, 'base64url').toString());
  assert.deepEqual([said.iss, said.scope, said.aud], ['robot@play.test', 'https://www.googleapis.com/auth/androidpublisher', 'https://oauth2.googleapis.com/token']);
  assert.equal(called(BUY)[0].headers.Authorization, 'Bearer pass');
  assert.deepEqual(JSON.parse(called('grant_pack')[0].body), { p_user: ANNA, p_pool: 'easypack', p_provider: 'play', p_ref: TOKEN });
  // Handed over first. The other way round, a failure between the two would lose it.
  const order = calls.map((c) => c.path);
  assert.ok(order.indexOf('/rest/v1/rpc/grant_pack') < order.indexOf(`${BUY}:consume`));
});

test('the same purchase twice is one pack, and finishes what was left undone', async () => {
  answers['/rest/v1/rpc/grant_pack'] = [200, 'again'];
  assert.deepEqual(await send(), [200, { said: 'again' }]);
  assert.equal(called(':consume').length, 1);
  answers[BUY] = [200, { purchaseState: 0, consumptionState: 1, obfuscatedExternalAccountId: ANNA }];
  await send();
  assert.equal(called(':consume').length, 1, 'used up already');
  answers[BUY] = [200, { purchaseState: 0, consumptionState: 0, obfuscatedExternalAccountId: ANNA }];
  answers[`${BUY}:consume`] = [500, {}];
  assert.deepEqual(await quiet(() => send()), [200, { said: 'again' }], 'the pack is theirs whatever Google says now');
});

test('nothing for a purchase that is made up, unpaid or refunded', async () => {
  answers[BUY] = [404, {}];
  assert.deepEqual(await send(), [200, { said: 'void' }]);
  answers[BUY] = [200, { purchaseState: 2 }];
  assert.deepEqual(await send(), [200, { said: 'pending' }]);
  answers[BUY] = [200, { purchaseState: 1, consumptionState: 1 }];
  assert.deepEqual(await send(), [200, { said: 'void' }]);
  answers[BUY] = [200, {}];
  assert.deepEqual(await send(), [200, { said: 'void' }]);
  assert.equal(called('grant_pack').length + called(':consume').length, 0);
});

test('the pack goes to whoever it was bought for, not to whoever asks', async () => {
  answers['/auth/v1/user'] = [200, { id: BEN }];
  assert.deepEqual(await send(), [200, { said: 'elsewhere' }]);
  assert.equal(JSON.parse(called('grant_pack')[0].body).p_user, ANNA);
  // Nobody was named: then it is theirs who has the proof.
  answers[BUY] = [200, { purchaseState: 0, consumptionState: 0 }];
  assert.deepEqual(await send(), [200, { said: 'given' }]);
  assert.equal(JSON.parse(called('grant_pack')[1].body).p_user, BEN);
});

test('a pack that cannot be filled is paid back', async () => {
  answers['/rest/v1/rpc/grant_pack'] = [200, 'none left'];
  assert.deepEqual(await send(), [200, { said: 'none left' }]);
  assert.equal(called(':refund').length, 1);
  answers[`${APP}/orders/GPA.1-2:refund`] = [403, {}];
  assert.equal((await quiet(() => send()))[0], 502, 'and if that fails the app asks again');
});

test('packs whose money went back are taken back', async () => {
  answers[`${APP}/purchases/voidedpurchases`] = [200, { voidedPurchases: [{ purchaseToken: 'old-1' }, { purchaseToken: 'old-2' }] }];
  await send();
  assert.deepEqual(called('revoke_pack').map((c) => JSON.parse(c.body)), [
    { p_provider: 'play', p_ref: 'old-1' }, { p_provider: 'play', p_ref: 'old-2' },
  ]);
  answers[`${APP}/purchases/voidedpurchases`] = [500, {}];
  assert.deepEqual(await quiet(() => send()), [200, { said: 'given' }], "someone else's refund never holds up a pack");
});

test('no login, no nonsense, and trouble is said as trouble', async () => {
  assert.equal((await send(undefined, 'Bearer sb_publishable_x'))[0], 401);
  for (const body of [null, {}, { pool: 'easypack' }, { pool: '../x', token: TOKEN }, { pool: 'easypack', token: `${TOKEN}/../x` }, { pool: 'easypack', token: 'short' }]) {
    assert.equal((await send(body))[0], 400);
  }
  assert.equal(calls.filter((c) => c.path.startsWith(APP)).length, 0);
  answers[BUY] = [503, {}];
  assert.equal((await quiet(() => send()))[0], 502);
  assert.equal((await quiet(() => send(undefined, undefined, { ...env, PLAY_SERVICE_ACCOUNT: undefined })))[0], 502);
  assert.equal(called('grant_pack').length, 0);
});
