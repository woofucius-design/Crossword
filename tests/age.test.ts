import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mayShare, rememberAge } from '@/account/age';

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
