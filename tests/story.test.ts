import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localISODate } from '@/data/dates';
import type { PackedCorpus } from '@/data/corpus';
import { expertIds, getPuzzle, starterIds } from '@/data/puzzles';
import { blankFor, readStory } from '@/game/story';
import corpusJson from '../src/data/corpus.json';

const corpus = corpusJson as unknown as PackedCorpus;

test('a story knows its words, in whatever form it needs them', () => {
  const s = readStory(['A voyage', 'Adrift', 'He was *marooned|MAROON* there, *wan* and cold. ¶ Then a ship came.']);
  assert.deepEqual(s.paragraphs, [
    [
      { text: 'He was ', at: 0 }, { text: 'marooned', word: 'MAROON', at: 1 }, { text: ' there, ', at: 2 },
      { text: 'wan', word: 'WAN', at: 3 }, { text: ' and cold.', at: 4 },
    ],
    [{ text: 'Then a ship came.', at: 5 }],
  ]);
  assert.deepEqual([blankFor('wan'), blankFor('blasé')], ['w__', 'b____']);
});

test('every puzzle has a story, and every word marked in it is one the puzzle teaches', () => {
  const start = Date.parse(`${corpus.anchor}T12:00:00Z`);
  // Those still to come can't be opened yet. Publishing has checked their words.
  const dailies = corpus.puzzles.map((_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10)).filter((d) => d <= localISODate());
  corpus.puzzles.forEach((x, i) => assert.ok(x.s && x.s[2].split('*').length >= 5, `daily ${i + 1}`));
  const bonus = corpus.bonus.flatMap((pack, a) => pack.map((_, b) => `pack-${a + 1}-${b + 1}`));
  for (const id of [...starterIds(), ...bonus, ...expertIds(), ...dailies]) {
    const p = getPuzzle(id);
    assert.equal(p.id, id);
    assert.ok(p.story, id);
    const taught = new Map(p.words.filter((w) => w.isSATVocab).map((w) => [w.vocab!, w.definition]));
    const words = p.story.paragraphs.flat().flatMap((x) => (x.word ? [x.word] : []));
    assert.ok(words.length >= 2, id);
    for (const w of words) assert.ok(taught.get(w), `${id}: ${w}`);
  }
});
