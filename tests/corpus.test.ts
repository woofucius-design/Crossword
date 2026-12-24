import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unpackPuzzle, type PackedCorpus } from '@/data/corpus';
import corpusJson from '../src/data/corpus.json';

// The contract between the Python pipeline and the app. If this fails, a
// player would have hit it.
const corpus = corpusJson as unknown as PackedCorpus;
const puzzles = corpus.puzzles.map((_, i) => unpackPuzzle(corpus, i));
const each = (f: (p: (typeof puzzles)[number]) => void) => puzzles.forEach(f);

test('every entry has a clue, and every SAT entry a definition and second clue', () => {
  each((p) =>
    p.words.forEach((w) => {
      assert.ok(w.clue?.trim(), `${p.date} ${w.id} ${w.answer} has no clue`);
      if (w.isSATVocab) assert.ok(w.definition && w.altClue, `${w.answer} is missing SAT data`);
    }),
  );
});

test('no clue contains its own answer', () => {
  each((p) =>
    p.words.forEach((w) => {
      assert.ok(!new RegExp(`\\b${w.answer}\\b`, 'i').test(`${w.clue} ${w.altClue ?? ''}`), w.answer);
    }),
  );
});

test('grids are symmetric, fully crossed and have no short or repeated entries', () => {
  each((p) => {
    const n = p.size.cols;
    assert.ok(n === 11 || n === 15);
    const crossed = new Map<string, number>();
    p.words.forEach((w) => {
      assert.ok(w.length >= 3, `${p.date} ${w.answer}`);
      for (let i = 0; i < w.length; i++) {
        const k = w.direction === 'across' ? `${w.row},${w.col + i}` : `${w.row + i},${w.col}`;
        crossed.set(k, (crossed.get(k) ?? 0) + 1);
      }
    });
    p.solution.forEach((row, r) =>
      row.forEach((ch, c) => {
        assert.equal(ch === '#', p.solution[n - 1 - r][n - 1 - c] === '#', `${p.date} symmetry`);
        if (ch !== '#') assert.equal(crossed.get(`${r},${c}`), 2, `${p.date} ${r},${c} uncrossed`);
      }),
    );
    assert.equal(new Set(p.words.map((w) => w.answer)).size, p.words.length, `${p.date} repeats`);
  });
});

test('Sundays are the big grid and every puzzle teaches something', () => {
  each((p) => {
    const sunday = new Date(`${p.date}T00:00:00Z`).getUTCDay() === 0;
    assert.equal(p.size.cols, sunday ? 15 : 11, p.date);
    assert.ok(p.words.filter((w) => w.isSATVocab).length >= 4, `${p.date} has too few SAT words`);
  });
});
