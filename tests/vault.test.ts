import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vault } from '../src/account/vault';

const store = () => {
  const m = new Map<string, string>();
  return {
    m, fail: false,
    async getItem(k: string) { return m.get(k) ?? null; },
    async setItem(k: string, v: string) {
      if (this.fail) throw new Error('full');
      m.set(k, v);
    },
    async removeItem(k: string) { m.delete(k); },
  };
};

test('a session goes into secure storage in pieces, and comes back whole', async () => {
  const [plain, secret] = [store(), store()];
  const v = vault(plain, secret);
  assert.equal(await v.getItem('s'), null);
  const long = JSON.stringify({ token: 'x'.repeat(2500), name: 'Zoë' });
  await v.setItem('s', long);
  assert.equal(await v.getItem('s'), long);
  assert.ok([...secret.m.values()].every((p) => Buffer.byteLength(p) < 2048));
  assert.ok(!JSON.stringify([...plain.m]).includes('xxx'), 'nothing secret outside');
  await v.setItem('s', 'short');
  assert.equal(await v.getItem('s'), 'short');
  assert.equal(secret.m.size, 1, 'the old pieces are gone');
  await v.removeItem('s');
  assert.deepEqual([plain.m.size, secret.m.size, await v.getItem('s')], [0, 0, null]);
});

test('a failed save keeps the old session; a deleted app or a new phone starts logged out', async () => {
  const [plain, secret] = [store(), store()];
  const v = vault(plain, secret);
  await v.setItem('s', 'old');
  secret.fail = true;
  await assert.rejects(v.setItem('s', 'new'));
  assert.equal(await v.getItem('s'), 'old');
  assert.equal(await vault(store(), secret).getItem('s'), null, 'an iPhone keeps secrets of deleted apps');
  assert.equal(await vault(plain, store()).getItem('s'), null, 'a backup has no secrets in it');
});
