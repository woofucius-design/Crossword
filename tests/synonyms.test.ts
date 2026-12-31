import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeTo, freshLikes, isTaught, likeWords, nearSynonyms, satDefinitions } from '@/data/puzzles';

const taught = satDefinitions().map(([w]) => w);

test('a word is likened to everyday ones, never to another it teaches', () => {
  const with_ = taught.filter((w) => likeWords(w).length > 0);
  assert.ok(with_.length > taught.length * 0.6, `${with_.length} of ${taught.length}`);
  for (const w of with_) {
    assert.ok(likeWords(w).length <= 2, w);
    for (const x of likeWords(w)) {
      assert.equal(x, x.toLowerCase());
      assert.ok(!isTaught(x.toUpperCase()) && x.toUpperCase() !== w, `${w}: ${x}`);
    }
  }
});

test('one the meaning already has is not said again', () => {
  const w = taught.find((x) => likeWords(x).length === 2)!;
  const [a, b] = likeWords(w);
  assert.deepEqual(freshLikes(w, `${a}; or something else`), [b]);
  assert.deepEqual(freshLikes(w, `un${a}ly`), [a, b]);
});

test('close words are told apart from both sides, and never both in one quiz question', () => {
  let n = 0;
  for (const w of taught) {
    for (const { word, note } of closeTo(w)) {
      n += 1;
      assert.ok(isTaught(word), word);
      assert.ok(closeTo(word).some((c) => c.word === w && c.note === note));
      assert.ok(nearSynonyms(w, word) && nearSynonyms(word, w));
    }
  }
  assert.ok(n > 200, String(n));
});
