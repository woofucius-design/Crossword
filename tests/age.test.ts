import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageOnPhone, mayShare, recallAge, rememberAge } from '@/account/age';

test('nothing is sent for someone under 13, whatever was said before', () => {
  const box = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  const g = globalThis as { window?: unknown };
  g.window = { localStorage: box(), sessionStorage: box() };
  try {
    assert.deepEqual([mayShare(true), mayShare(false), mayShare(null)], [true, false, false]);
    rememberAge('ok');
    assert.ok(mayShare(true));
    rememberAge('young');
    assert.deepEqual([mayShare(true), mayShare(null)], [false, false]);
  } finally {
    delete g.window;
  }
});

test('on a phone: too young is kept, old enough only until the app closes', () => {
  const day = 86_400_000;
  const kept: number[] = [];
  ageOnPhone(0, (at) => kept.push(at));
  assert.equal(recallAge(), 'unknown');
  rememberAge('ok');
  assert.equal(recallAge(), 'ok');
  rememberAge('unknown');
  assert.equal(recallAge(), 'unknown');
  rememberAge('young');
  assert.deepEqual([recallAge(), kept.length], ['young', 1]);
  // The app was closed and opened: a second try at the question doesn't undo it.
  ageOnPhone(kept[0], () => {});
  rememberAge('ok');
  assert.deepEqual([recallAge(), recallAge(kept[0] + 181 * day)], ['young', 'ok']);
});
