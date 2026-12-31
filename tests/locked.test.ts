import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getPuzzle } from '@/data/puzzles';

interface Played { grid: string; clues: Record<string, string> }
const locked = JSON.parse(readFileSync(new URL('../puzzle-pipeline/data/locked.json', import.meta.url), 'utf8')) as Record<string, Played>;

test('puzzles people are playing are the ones they started', () => {
  const names = Object.keys(locked);
  assert.ok(names.filter((n) => n.startsWith('starter ')).length === 12 && names.includes('2026-12-31'));
  for (const n of names) {
    const p = getPuzzle(n.replace(' ', '-'));
    assert.equal(p.solution.flat().join(''), locked[n].grid, n);
    for (const w of p.words) assert.equal(w.clue.toLowerCase(), locked[n].clues[w.answer].toLowerCase(), `${n}: ${w.answer}`);
  }
});
