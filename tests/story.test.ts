import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unpackBonus, type PackedCorpus } from '@/data/corpus';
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

test('every word marked in a story is one its puzzle teaches, so a tap has something to say', () => {
  let n = 0;
  corpus.bonus.forEach((pack, a) => pack.forEach((packed, b) => {
    if (!packed.s) return;
    n += 1;
    const p = unpackBonus(corpus, a, b);
    const taught = new Map(p.words.filter((w) => w.isSATVocab).map((w) => [w.vocab!, w.definition]));
    for (const part of p.story!.paragraphs.flat()) if (part.word) assert.ok(taught.get(part.word), `${p.id}: ${part.word}`);
  }));
  assert.ok(n >= 5);
});
