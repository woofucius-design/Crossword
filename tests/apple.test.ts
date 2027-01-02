import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { appleNotice, applePurchase } from '../supabase/functions/_shared/apple';
import type { Env } from '../supabase/functions/_shared/shop';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const env: Env = {
  SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}',
  APPLE_ISSUER_ID: 'issuer', APPLE_KEY_ID: 'KEY1', APPLE_PRIVATE_KEY: pem,
};
const ANNA = '11111111-1111-4111-8111-111111111111';
const BEN = '22222222-2222-4222-8222-222222222222';
const ID = '700001234';
const REAL = `https://api.storekit.apple.com/inApps/v1/transactions/${ID}`;
const TRIAL = `https://api.storekit-sandbox.apple.com/inApps/v1/transactions/${ID}`;
const sealed = (o: object) => `h.${Buffer.from(JSON.stringify(o)).toString('base64url')}.s`;
const sale = (more: object = {}) => ({
  signedTransactionInfo: sealed({ transactionId: ID, bundleId: 'com.dexword.app', productId: 'easypack', appAccountToken: ANNA.toUpperCase(), ...more }),
});

interface Call { url: string; headers: Record<string, string>; body: string }
let calls: Call[] = [];
let answers: Record<string, [number, unknown]> = {};
const real = globalThis.fetch;
const err = console.error;
beforeEach(() => {
  calls = [];
  console.error = () => {};
  answers = {
    'https://db.test/auth/v1/user': [200, { id: ANNA }],
    [REAL]: [200, sale()],
    'https://db.test/rest/v1/rpc/grant_pack': [200, 'given'],
    'https://db.test/rest/v1/rpc/revoke_pack': [200, true],
  };
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body ?? '') });
    const [status, body] = answers[url] ?? [404, { errorCode: 4040010 }];
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = real;
  console.error = err;
});
const called = (end: string) => calls.filter((c) => c.url.endsWith(end));
const post = (body: unknown, auth = 'Bearer eyJhbGciOi.x.y') =>
  new Request('https://f.test', { method: 'POST', body: JSON.stringify(body), headers: { authorization: auth } });
const send = async (body: unknown = { pool: 'easypack', token: ID }, auth?: string, e = env) => {
  const res = await applePurchase(post(body, auth), e);
  return [res.status, await res.json()] as const;
};
const notice = async (body: unknown) => (await appleNotice(post(body), env)).status;

test('a purchase is looked up with Apple, and hands over what Apple says it is', async () => {
  assert.deepEqual(await send({ pool: 'expertpack', token: ID }), [200, { said: 'given' }]);
  const [head, claim, sig] = calls.find((c) => c.url === REAL)!.headers.Authorization.slice(7).split('.');
  assert.ok(createVerify('SHA256').update(`${head}.${claim}`).verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, sig, 'base64url'));
  const read = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString());
  assert.deepEqual(read(head), { alg: 'ES256', typ: 'JWT', kid: 'KEY1' });
  const { iss, aud, bid, iat, exp } = read(claim);
  assert.deepEqual([iss, aud, bid, exp - iat], ['issuer', 'appstoreconnect-v1', 'com.dexword.app', 300]);
  assert.deepEqual(JSON.parse(called('grant_pack')[0].body), { p_user: ANNA, p_pool: 'easypack', p_provider: 'apple', p_ref: ID });
  // A key whose line breaks were written out on the way into the settings.
  assert.equal((await send(undefined, undefined, { ...env, APPLE_PRIVATE_KEY: pem.replace(/\n/g, '\\n') }))[0], 200);
});

test('a trial sale counts, under a name of its own', async () => {
  for (const notYet of [404, 401]) {
    answers[REAL] = [notYet, {}];
    answers[TRIAL] = [200, sale()];
    assert.deepEqual(await send(), [200, { said: 'given' }]);
  }
  assert.equal(JSON.parse(called('grant_pack')[1].body).p_ref, `trial ${ID}`);
});

test('nothing for a sale that is made up, of another app, or paid back', async () => {
  delete answers[REAL];
  assert.deepEqual(await send(), [200, { said: 'void' }]);
  answers[REAL] = [200, sale({ bundleId: 'com.other.app' })];
  assert.deepEqual(await send(), [200, { said: 'void' }]);
  assert.equal(called('revoke_pack').length, 0);
  answers[REAL] = [200, sale({ revocationDate: 1 })];
  assert.deepEqual(await send(), [200, { said: 'void' }]);
  assert.equal(called('revoke_pack').length, 1);
  assert.equal(called('grant_pack').length, 0);
});

test('the pack goes to whoever it was bought for', async () => {
  answers['https://db.test/auth/v1/user'] = [200, { id: BEN }];
  assert.deepEqual(await send(), [200, { said: 'elsewhere' }]);
  assert.equal(JSON.parse(called('grant_pack')[0].body).p_user, ANNA);
  answers['https://db.test/rest/v1/rpc/grant_pack'] = [200, 'none left'];
  assert.deepEqual(await send(), [200, { said: 'none left' }], 'the app keeps it open');
});

test('trouble is said as trouble, and the app asks again', async () => {
  answers[REAL] = [500, {}];
  assert.equal((await send())[0], 502);
  answers[REAL] = [401, {}];
  assert.equal((await send())[0], 502, 'a wrong key is no verdict on the sale');
  assert.equal((await send(undefined, undefined, { ...env, APPLE_KEY_ID: '' }))[0], 502);
  assert.equal((await send(undefined, 'Bearer sb_publishable_x'))[0], 401);
  for (const body of [null, {}, { token: 7 }, { token: '12/../3' }, { token: '' }]) assert.equal((await send(body))[0], 400);
  assert.equal(called('grant_pack').length, 0);
});

test("a refund takes the pack back, on Apple's word and nobody else's", async () => {
  const says = { signedPayload: sealed({ notificationType: 'REFUND', data: sale({ revocationDate: 1 }) }) };
  // Made up: Apple itself knows of no refund.
  assert.equal(await notice(says), 200);
  assert.equal(called('revoke_pack').length, 0);
  answers[REAL] = [200, sale({ revocationDate: 1 })];
  assert.equal(await notice(says), 200);
  assert.deepEqual(JSON.parse(called('revoke_pack')[0].body), { p_provider: 'apple', p_ref: ID });
  answers[REAL] = [500, {}];
  assert.equal(await notice(says), 502, 'so that Apple tells us again');
  assert.equal(await notice({ signedPayload: sealed({ notificationType: 'TEST', data: {} }) }), 200);
  for (const body of [null, {}, { signedPayload: 'x' }]) assert.equal(await notice(body), 400);
});
