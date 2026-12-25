import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unpackBonus, unpackDaily, unpackStarter, type PackedCorpus } from '@/data/corpus';
import { hasExpert } from '@/data/puzzles';
import corpusJson from '../src/data/corpus.json';

// The contract between the Python pipeline and the app. If this fails, a
// player would have hit it.
const corpus = corpusJson as unknown as PackedCorpus;
const dailies = corpus.puzzles.map((_, i) => unpackDaily(corpus, i));
const starters = corpus.starters.map((_, i) => unpackStarter(corpus, i));
const bonus = corpus.bonus.flatMap((pack, p) => pack.map((_, i) => unpackBonus(corpus, p, i)));
const puzzles = [...starters, ...bonus, ...dailies];
const each = (f: (p: (typeof puzzles)[number]) => void) => puzzles.forEach(f);

test('every entry has a clue, and every SAT entry a definition and second clue', () => {
  each((p) =>
    p.words.forEach((w) => {
      assert.ok(w.clue?.trim(), `${p.id} ${w.id} ${w.answer} has no clue`);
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
    assert.ok([7, 9, 11, 15].includes(n));
    const crossed = new Map<string, number>();
    p.words.forEach((w) => {
      assert.ok(w.length >= 3, `${p.id} ${w.answer}`);
      for (let i = 0; i < w.length; i++) {
        const k = w.direction === 'across' ? `${w.row},${w.col + i}` : `${w.row + i},${w.col}`;
        crossed.set(k, (crossed.get(k) ?? 0) + 1);
      }
    });
    p.solution.forEach((row, r) =>
      row.forEach((ch, c) => {
        assert.equal(ch === '#', p.solution[n - 1 - r][n - 1 - c] === '#', `${p.id} symmetry`);
        if (ch !== '#') assert.equal(crossed.get(`${r},${c}`), 2, `${p.id} ${r},${c} uncrossed`);
      }),
    );
    assert.equal(new Set(p.words.map((w) => w.answer)).size, p.words.length, `${p.id} repeats`);
  });
});

test('Sundays are the big grid and every puzzle teaches something', () => {
  dailies.forEach((p) => {
    const sunday = new Date(`${p.id}T00:00:00Z`).getUTCDay() === 0;
    assert.equal(p.size.cols, sunday ? 15 : 11, p.id);
  });
  each((p) => assert.ok(p.words.filter((w) => w.isSATVocab).length >= 4, `${p.id} has too few SAT words`));
});

test('the starter pack ramps up in size and shares no grid with the dailies', () => {
  const sizes = starters.map((p) => p.size.cols);
  assert.deepEqual(sizes, [7, 7, 7, 7, 9, 9, 9, 11, 11, 11, 11, 15]);
  const grids = corpus.puzzles.map((p) => p.g);
  corpus.starters.forEach((p) => assert.ok(!grids.includes(p.g)));
  assert.equal(new Set(puzzles.map((p) => p.id)).size, puzzles.length, 'ids are unique');
});

test('nothing played back to back repeats an answer, a plural of it, or a clue', () => {
  // The first day's binge, then each later pack on its own.
  const packs = corpus.bonus.map((pack, p) => pack.map((_, i) => unpackBonus(corpus, p, i)));
  const runs = [[...starters, ...packs[0]], ...packs.slice(1)];
  runs.forEach((run) => {
    const seen = new Map<string, string>();
    run.forEach((p) =>
      p.words.forEach((w) => {
        const base = w.answer.length > 3 ? w.answer.replace(/(?<!S)S$/, '') : w.answer;
        for (const key of [base, `clue:${w.clue.toLowerCase()}`]) {
          assert.ok(!seen.has(key), `${key} in ${seen.get(key)} and ${p.name}`);
          seen.set(key, p.name);
        }
      }),
    );
  });
});

test('Expert clues come for whole puzzles, never repeat or give the answer away', () => {
  const ready = puzzles.filter(hasExpert);
  assert.ok(ready.some((p) => p.id === 'starter-12'));
  ready.forEach((p) => {
    const clues = p.words.map((w) => w.expertClue!.toLowerCase());
    assert.equal(new Set(clues).size, clues.length, p.id);
    p.words.forEach((w) => {
      assert.notEqual(w.expertClue, w.clue, w.answer);
      assert.ok(!new RegExp(`\\b${w.answer}`, 'i').test(w.expertClue!), w.answer);
    });
  });
});
