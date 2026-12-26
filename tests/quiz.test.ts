import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nearSynonyms, satDefinitions } from '@/data/puzzles';
import { buildQuestions, wrongDefinitions } from '@/data/quiz';

const all = satDefinitions();

test('every SAT word gets a fair question: four different definitions, one right', () => {
  const meaning = new Map(all.map(([w, d]) => [d, w]));
  const questions = buildQuestions(all.map(([word, definition]) => ({ word, definition })));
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
