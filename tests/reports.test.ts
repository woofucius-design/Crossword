import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Recorder } from '@/reports/trace';
import { codeOf } from '@/reports/config';
import { getPuzzle } from '@/data/puzzles';

const p = getPuzzle('starter-1');

test('a solve is recorded key by key', () => {
  const r = new Recorder([], 0);
  r.look('1A', 1500);
  r.letters(p, {}, { '0,0': 'A' }, { '0,0': 'across' }, 2700);
  r.letters(p, { '0,0': 'A' }, { '0,0': 'B' }, { '0,0': 'down' }, 3000);
  r.letters(p, { '0,0': 'B' }, {}, {}, 3100);
  r.hint('letter', 3500);
  r.letters(p, {}, { '1,3': 'Z' }, {}, 3500);
  assert.deepEqual(r.trace, ['15?1A', '12a00A', '3d00B', '1x00', '4!letter', '0r0aZ']);
  assert.equal(r.typed, 2, 'erasing and reveals are not typing');
});

test('a break is not counted as thinking, and unchanged letters are not events', () => {
  const r = new Recorder([], 0);
  r.letters(p, {}, { '0,0': 'A' }, { '0,0': 'across' }, 3_600_000);
  r.letters(p, { '0,0': 'A' }, { '0,0': 'A' }, { '0,0': 'down' }, 3_601_000);
  assert.deepEqual(r.trace, ['1800a00A']);
});

test('a resumed solve carries on, and a runaway one stops growing', () => {
  const r = new Recorder(['5a00A'], 0);
  r.hint('check', 100);
  assert.deepEqual(r.trace, ['5a00A', '1!check']);
  for (let i = 0; i < 5000; i++) r.hint('check', 100);
  assert.equal(r.trace.length, 4000);
});

test('only a short code is ever shown', () => {
  assert.equal(codeOf('ab12cd34-0000-4000-8000-000000000000'), 'AB12CD');
});

test('opening a puzzle again keeps the thinking done just before leaving', () => {
  const r = new Recorder(['16?1A', '20a00A'], 0);
  r.reopened(187);
  assert.deepEqual(r.trace, ['16?1A', '20a00A', '1834~']);
  r.reopened(187);
  assert.equal(r.trace.at(-1), '0~', 'and only once');
  assert.equal(r.typed, 1);
});
