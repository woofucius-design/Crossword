import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alsoFits, nearSynonyms, satDefinitions, wordInContext, wordInUse } from '@/data/puzzles';
import { buildQuestions, wrongDefinitions } from '@/data/quiz';

const all = satDefinitions();

test('every SAT word gets a fair question: four different definitions, one right', () => {
  const meaning = new Map(all.map(([w, d]) => [d, w]));
  const questions = all.flatMap(([word, definition]) => buildQuestions([{ word, definition, mastery: 'learning' }]));
  assert.equal(questions.length, all.length);
  for (const q of questions) {
    assert.equal(new Set(q.options).size, 4, q.word);
    assert.equal(q.options[q.correctIndex], all.find(([w]) => w === q.word)![1]);
    q.options.forEach((o, i) => {
      if (i !== q.correctIndex) assert.ok(!nearSynonyms(q.word, meaning.get(o)!), `${q.word} / ${meaning.get(o)}`);
    });
  }
});

test('the answer does not stand out by its form', () => {
  const verbs = all.filter(([, d]) => d.startsWith('to '));
  for (const [w, d] of verbs) assert.ok(wrongDefinitions(w, d).every((x) => x.startsWith('to ')), w);
});

test('wrong answers come from everywhere, not a list that can be learned', () => {
  const [word, definition] = all[0];
  const seen = new Set(Array.from({ length: 30 }, () => wrongDefinitions(word, definition)).flat());
  assert.ok(seen.size > 40, `${seen.size} different ones in 90`);
});

test('a definition that shares a key word could pass for right, so it is left out', () => {
  const pool: [string, string][] = [
    ['TUMULT', 'a noisy commotion'], ['ADO', 'fuss and commotion'], ['FOP', 'a man vain about his clothes'],
    ['NAVE', 'the main part of a church'], ['ODE', 'a lyric poem'],
  ];
  assert.deepEqual(wrongDefinitions('RUCKUS', 'a loud commotion', pool).sort(),
    ['a lyric poem', 'a man vain about his clothes', 'the main part of a church']);
});

test('each level has its own question', () => {
  const ask = (mastery: 'new' | 'learning' | 'familiar' | 'strong' | 'mastered', word = 'LUCID') =>
    buildQuestions([{ word, definition: 'clearly expressed', mastery }])[0];
  for (const m of ['new', 'learning'] as const) {
    assert.deepEqual([ask(m).sentence, ask(m).recall, ask(m).options.length], [undefined, undefined, 4]);
    assert.match(ask(m).use!, /_/, 'read in a sentence');
  }
  for (const m of ['familiar', 'mastered'] as const) {
    const q = ask(m);
    assert.match(q.sentence!, /_/);
    assert.equal(q.options[q.correctIndex], 'LUCID');
    assert.equal(new Set(q.options).size, 4);
  }
  assert.deepEqual([ask('strong').recall, ask('strong').options], [true, []], 'nothing to choose from');
  const none = ask('familiar', 'NOTAWORD');
  assert.deepEqual([none.sentence, none.options.length], [undefined, 4], 'no sentence for it: ask the meaning');
});

test('every word has a sentence to read it in, apart from the one with a blank', () => {
  assert.deepEqual(all.filter(([w]) => !wordInUse(w)).map(([w]) => w), []);
  for (const [w] of all) {
    const [text] = wordInUse(w)!;
    assert.equal(text.split('_').length, 2, `${w}: ${text}`);
    assert.ok(!text.toUpperCase().includes(w), `${w}: ${text}`);
    assert.notEqual(text, wordInContext(w)?.[0]);
    const before = /\b(an?) _/i.exec(text)?.[1].toLowerCase();
    if (before) assert.equal(before, /^([AIO]|E(?!U)|U(?!N[AI](?!N?T)|S|TI|TO))/.test(w) ? 'an' : 'a', `${w}: ${text}`);
  }
});

test('every sentence has one blank and does not give its word away', () => {
  const words = all.map(([w]) => w).filter((w) => wordInContext(w));
  assert.ok(words.length > all.length * 0.95, `${words.length} of ${all.length}`);
  for (const w of words) {
    const [sentence, ...wrong] = wordInContext(w)!;
    assert.equal(sentence.split('_').length, 2, w);
    const root = w.toLowerCase().slice(0, Math.max(4, w.length - 3));
    assert.ok(!sentence.toLowerCase().split(/[^a-z]+/).some((t) => t.startsWith(root)), `${w}: ${sentence}`);
    assert.ok(wrong.length >= 3 && !wrong.includes(w), w);
    for (const x of wrong) assert.ok(!nearSynonyms(w, x), `${w} / ${x}`);
  }
});

test('no word in a quiz is a wrong choice for another', () => {
  const meaning = new Map(all.map(([w, d]) => [d, w]));
  for (let from = 0; from + 6 <= all.length; from += 6) {
    const words = all.slice(from, from + 6).map(([word, definition], i) => ({
      word, definition, mastery: (['learning', 'familiar'] as const)[i % 2],
    }));
    const names = words.map((w) => w.word);
    for (const q of buildQuestions(words)) {
      const wrong = q.options.filter((_, i) => i !== q.correctIndex).map((o) => (q.sentence ? o : meaning.get(o)!));
      assert.deepEqual(wrong.filter((w) => names.includes(w)), [], q.word);
    }
  }
});

test('another word that fits the meaning is known, so it can get another try', () => {
  assert.ok(alsoFits('PERSISTENCE').includes('PERSEVERING'));
  const [q] = buildQuestions([{ word: 'PERSISTENCE', definition: 'x', mastery: 'strong' }]);
  assert.deepEqual(q.also, alsoFits('PERSISTENCE'));
  for (const [w] of all) {
    for (const x of alsoFits(w)) assert.ok(x !== w && x.length === w.length && x[0] === w[0], `${w} / ${x}`);
  }
});
