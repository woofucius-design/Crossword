import { vocabTag } from '@/game/logic';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPack, unpackBonus, unpackExtra, unpackDaily, unpackExpert, unpackStarter, type PackedCorpus } from '@/data/corpus';
import { newIn } from '@/data/levels';
import { rarityOf } from '@/data/rarity';
import { nearSynonyms, relativesOf } from '@/data/puzzles';
import corpusJson from '../src/data/corpus.json';

// The contract between the Python pipeline and the app. If this fails, a
// player would have hit it.
const corpus = corpusJson as unknown as PackedCorpus;
const dailies = corpus.puzzles.map((_, i) => unpackDaily(corpus, i));
const starters = corpus.starters.map((_, i) => unpackStarter(corpus, i));
const bonus = corpus.bonus.flatMap((pack, p) => pack.map((_, i) => unpackBonus(corpus, p, i)));
const experts = (corpus.experts ?? []).map((_, i) => unpackExpert(corpus, i));
const puzzles = [...starters, ...bonus, ...experts, ...dailies];
const each = (f: (p: (typeof puzzles)[number]) => void) => puzzles.forEach(f);

test('every entry has a clue, and every SAT entry a definition and second clue', () => {
  each((p) =>
    p.words.forEach((w) => {
      assert.ok(w.clue?.trim(), `${p.id} ${w.id} ${w.answer} has no clue`);
      if (w.isSATVocab) assert.ok(w.definition && (w.altClue || corpus.forms?.[w.answer]), `${w.answer} is missing SAT data`);
    }),
  );
});

test('a synonym Sunday shares one clue among its theme words, and only them', () => {
  // A made-up grid: the real ones come and go with the calendar.
  const square = { c: 'Brief', g: 'CATAPETAR', f: ['CAT', 'TAR'], n: ['one', 'two'] };
  const tiny: PackedCorpus = {
    ...corpus, puzzles: [square], phrases: { TAR: ['T AR', 'CAT'] },
    clues: { ...corpus.clues, CAT: 'x', APE: 'y', TAR: 'z' }, sat: { CAT: ['d', 'a'] }, expert: { CAT: 'e' },
  };
  const p = unpackDaily(tiny, 0);
  assert.equal(p.name, 'In Other Words #1');
  const of = (w: string) => p.words.find((x) => x.answer === w)!;
  assert.deepEqual([of('CAT').clue, of('TAR').clue, of('APE').clue], ['Brief', 'Brief', 'y']);
  assert.equal(of('CAT').expertClue, undefined, 'Expert mode keeps the shared clue');
  assert.ok(!of('TAR').isSATVocab, 'a phrase stands for no one word here');
  assert.deepEqual(p.theme!.words, [{ word: 'CAT', note: 'one' }, { word: 'T AR', note: 'two' }]);
  dailies.filter((d) => d.theme).forEach((d) => {
    const same = d.words.filter((w) => w.clue === d.theme!.clue);
    assert.deepEqual(same.filter((w) => !w.isMarquee), [], d.id);
    assert.equal(same.length, d.theme!.words.length);
    assert.ok(d.theme!.words.every((w) => w.note), d.id);
  });
});

test('no clue contains its own answer', () => {
  each((p) =>
    p.words.forEach((w) => {
      assert.ok(!new RegExp(`\\b${w.answer}\\b`, 'i').test(`${w.clue} ${w.altClue ?? ''}`), w.answer);
    }),
  );
});

test('two clues never give each other away, as ISLE "___ of Man" and MAN "Isle of ___" did', () => {
  each((p) =>
    p.words.forEach((a) =>
      p.words.forEach((b) => {
        const says = (clue: string, w: string) => w.length > 2 && new RegExp(`\\b${w}\\b`, 'i').test(clue);
        assert.ok(a === b || !(says(a.clue, b.answer) && says(b.clue, a.answer)), `${p.id}: ${a.answer}, ${b.answer}`);
      }),
    ),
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
  each((p) => assert.ok(p.words.filter((w) => w.isSATVocab).length >= (p.size.cols === 7 ? 3 : 4), `${p.id} has too few SAT words`));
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
        // The short fill of an Expert puzzle may have come up before, by another clue.
        // Nor will anyone mind a second EVE.
        const short = (p.difficulty === 'Expert' && w.answer.length <= (w.isSATVocab ? 4 : 6)) || (w.answer.length === 3 && !w.isSATVocab);
        for (const key of [...(short ? [] : [base]), `clue:${w.clue.toLowerCase()}`]) {
          assert.ok(!seen.has(key), `${key} in ${seen.get(key)} and ${p.name}`);
          seen.set(key, p.name);
        }
      }),
    );
  });
});

test('Expert clues belong to the Expert shelf alone, never repeat or give the answer away', () => {
  for (const p of puzzles) if (p.kind !== 'expert') assert.ok(!p.words.some((w) => w.expertClue), p.id);
  experts.forEach((p) => {
    // A few answers keep their plain clue, as long as most don't.
    assert.ok(p.words.filter((w) => w.expertClue || w.phrase).length > p.words.length / 2, p.id);
    const clues = p.words.map((w) => (w.expertClue ?? w.clue).toLowerCase());
    assert.equal(new Set(clues).size, clues.length, p.id);
    p.words.forEach((w) => {
      if (!w.expertClue) return;
      // Whatever is behind it has to say something else.
      if (!w.phrase) assert.notEqual(w.expertClue, w.clue, w.answer);
      assert.ok(!new RegExp(`\\b${w.answer}`, 'i').test(w.expertClue), w.answer);
    });
  });
});

test('an everyday word to remember one by is short, new to it and not a word taught', () => {
  const hooks = Object.entries(corpus.hooks!);
  assert.ok(hooks.length > 150);
  for (const [word, [hook, note]] of hooks) {
    assert.ok(corpus.sat[word], word);
    assert.ok(hook && note && hook.length + note.length <= 70 && !/[.]$/.test(note), `${word}: ${hook}, ${note}`);
    assert.notEqual(hook.toUpperCase(), word);
  }
});

test('words from beyond the SAT stay out of all but Hard and Expert puzzles', () => {
  let met = 0;
  each((p) => {
    const n = p.words.filter((w) => w.arcane).length;
    met += n;
    const most = p.kind === 'expert' || p.difficulty === 'Expert' ? 2 : p.difficulty === 'Hard' ? 1 : 0;
    assert.ok(n <= most, `${p.id}, ${p.difficulty}, has ${n}`);
  });
  assert.ok(met > 0);
  for (const w of corpus.arcane!) assert.ok(corpus.sat[w] && corpus.context![w], `${w} is taught like any other`);
});

test('a phrase is clued by the SAT word it means, and teaches that word', () => {
  const phrases = experts.flatMap((p) => p.words.filter((w) => w.phrase));
  assert.ok(phrases.length > 0);
  phrases.forEach((w) => {
    assert.equal(w.phrase!.replace(/ /g, ''), w.answer);
    // Or in the form the answer needs: "Effaced", for ERASED.
    if (w.phrase!.includes(' ')) assert.equal(w.clue.toUpperCase(), w.vocab);
    else assert.ok(w.clue.toUpperCase().startsWith(w.vocab!.slice(0, -1)), w.clue);
    assert.ok(w.isSATVocab && w.definition);
  });
  // Never the word itself as an answer beside its own phrase.
  experts.forEach((p) => {
    const answers = p.words.map((w) => w.answer);
    p.words.filter((w) => w.phrase).forEach((w) => assert.ok(!answers.includes(w.vocab!), w.vocab));
  });
});

test('the quiz knows which words are too close to choose between', () => {
  assert.ok(nearSynonyms('LOQUACIOUS', 'GARRULOUS') && nearSynonyms('GARRULOUS', 'LOQUACIOUS'));
  assert.ok(!nearSynonyms('LOQUACIOUS', 'TACITURN'));
  corpus.synonyms!.forEach((g) => assert.equal(new Set(g).size, g.length));
});

test('livelier clues even out a puzzle, and the plain one is a free hint', () => {
  dailies.forEach((d, i) => {
    const chosen = corpus.puzzles[i].k ?? {};
    Object.entries(chosen).forEach(([answer, clue]) => {
      const w = d.words.find((x) => x.answer === answer)!;
      assert.equal(w?.clue, clue, `${d.id} ${answer}`);
      // Vocabulary in a form of its own: "Staggered". Its meaning is the hint.
      if (corpus.puzzles[i].v?.[answer]) return assert.equal(w.altClue, corpus.puzzles[i].h?.[answer] ?? w.definition);
      assert.ok(!w.phrase, `${d.id} ${answer}`);
      assert.equal(w.altClue, corpus.puzzles[i].h?.[answer] ?? corpus.clues[answer], `${answer} keeps its plain clue as a hint, or a better one`);
    });
    const clues = d.words.filter((w) => !(d.theme && w.isMarquee)).map((w) => w.clue.toLowerCase());
    assert.equal(new Set(clues).size, clues.length, `${d.id} says something twice`);
  });
});

test('a week of dailies is four Easy, two Medium and one Hard, on Saturday', () => {
  dailies.forEach((d, i) => {
    // The first days were made before there was a pattern.
    if (new Date(`${d.id}T00:00:00Z`).getUTCDay() !== 1 || d.id < '2026-12-28') return;
    const week = dailies.slice(i, i + 7).map((x) => x.difficulty[0]).join('');
    assert.equal(week, 'EEEEMHM'.slice(0, week.length), `the week of ${d.id}`);
  });
});

test('every puzzle says how hard it is, and starters show the range', () => {
  each((p) => assert.ok(['Easy', 'Medium', 'Hard', 'Expert'].includes(p.difficulty), p.id));
  assert.ok(experts.every((p) => p.difficulty === 'Expert'));
  // The whole range from day one, or a strong player takes the app for an easy one.
  const levels = starters.map((p) => p.difficulty);
  assert.ok(levels.slice(0, 6).every((d) => d === 'Easy'), 'a gentle way in');
  assert.ok(levels.filter((d) => d === 'Medium').length >= 2 && levels.filter((d) => d === 'Hard').length >= 2, `${levels}`);
  const seen = new Set(dailies.map((p) => p.difficulty));
  assert.equal(seen.size, 3, 'the dailies cover the range');
});

test('bonus packs get harder slowly', () => {
  const steps = corpus.bonus.map((pack, p) => {
    const scores = pack.map((_, i) => ['Easy', 'Medium', 'Hard', 'Expert'].indexOf(unpackBonus(corpus, p, i).difficulty));
    return scores.reduce((a, b) => a + b) / scores.length;
  });
  assert.ok(steps[0] < 1, 'the first is gentle');
  assert.ok(steps.at(-1)! > 1.75, 'the last is mostly Hard');
  assert.equal(unpackBonus(corpus, 5, 5).difficulty, 'Expert', 'with an Expert finale');
  steps.forEach((x, i) => {
    if (i === 0) return;
    assert.ok(x >= steps[i - 1], `pack ${i + 1} is no easier than the one before: ${steps}`);
    assert.ok(x - steps[i - 1] <= 1, 'and not a shock');
  });
});

test('a pack from outside the app adds its puzzles and words, and changes nothing else', () => {
  const pack = {
    extra: { name: 'Test Pack', about: '', puzzles: [{ g: 'CATAPETAR', f: ['CAT'] }] },
    clues: { CAT: 'x', APE: 'theirs', TAR: 'z' }, sat: { CAT: ['d', 'a'] as [string, string] },
  };
  const own = { ...corpus, clues: { ...corpus.clues, APE: 'ours' } };
  const both = addPack(own, pack);
  const p = unpackExtra(both, 0);
  assert.deepEqual([p.id, p.name, p.kind], ['extra-1', 'Test Pack #1', 'bonus']);
  assert.equal(p.words.find((w) => w.answer === 'APE')!.clue, 'ours');
  assert.deepEqual([both.starters, both.puzzles, both.bonus], [corpus.starters, corpus.puzzles, corpus.bonus]);
  assert.equal(corpus.extra, undefined, 'the app itself ships without one');
});

test("an Expert puzzle's own clue comes before the one from the list", () => {
  const own = { ...corpus, experts: [{ g: 'CATAPETAR', f: ['CAT'], k: { APE: 'its own' } }],
    clues: { ...corpus.clues, CAT: 'x', APE: 'y', TAR: 'z' }, expert: { APE: 'listed', TAR: 'listed too' } } as PackedCorpus;
  const word = (w: string) => unpackExpert(own, 0).words.find((x) => x.answer === w)!;
  assert.deepEqual([word('APE').expertClue, word('TAR').expertClue], ['its own', 'listed too']);
  assert.equal(word('APE').clue, 'y', 'with the plain one still there for a hint');
});

test('another form of an SAT word counts as the word', () => {
  const small = {
    ...corpus, sat: { APE: ['a big monkey', 'Gorilla'] }, forms: { APES: 'APE' }, levels: { APE: 4 },
    clues: { ...corpus.clues, APES: 'Gorillas', PEAR: 'x' }, starters: [{ g: '####APES########', f: [] }],
  } as unknown as PackedCorpus;
  const [w] = unpackStarter(small, 0).words;
  assert.deepEqual([w.answer, w.vocab, w.isSATVocab, w.definition, w.level], ['APES', 'APE', true, 'a big monkey', 4]);
  assert.equal(w.clue, 'Gorillas');
  assert.equal(w.altClue, undefined, "the word's other clue is no good for this form of it");
  for (const [form, base] of Object.entries(corpus.forms!)) {
    assert.ok(corpus.sat[base]?.[0] && !corpus.sat[form], form);
  }
  assert.ok(Object.keys(corpus.forms!).length > 20);
  assert.equal(corpus.forms!.LEAD, undefined, 'spelling is no proof');
});

test('no puzzle has two words of one family, and no quiz offers one for the other', () => {
  const vocab = (w: { vocab?: string; answer: string }) => w.vocab ?? w.answer;
  for (const p of puzzles) {
    const words = p.words.filter((w) => w.isSATVocab).map(vocab);
    assert.equal(new Set(words).size, words.length, p.id);
    for (const w of words) for (const r of relativesOf(w)) assert.ok(!words.includes(r), `${p.id}: ${w} ${r}`);
  }
  const [word, [relative]] = Object.entries(corpus.related!).find(([w, [r]]) => corpus.sat[w] && corpus.sat[r])!;
  assert.ok(relativesOf(word).includes(relative) && relativesOf(relative).includes(word));
  assert.ok(nearSynonyms(word, relative));
  for (const [w, [, ...wrong]] of Object.entries(corpus.context!)) {
    assert.ok(!wrong.some((x) => relativesOf(w).includes(x)), w);
  }
});

test('words once taught are answers like any other now', () => {
  assert.ok(corpus.dropped!.includes('QUIET'));
  for (const w of corpus.dropped!) assert.ok(!(w in corpus.sat) && !corpus.context![w], w);
});

test('each difficulty is explained once, with everything below it', () => {
  const levels = (d: 'Easy' | 'Medium' | 'Hard' | 'Expert', met?: string[]) => newIn(d, met).map((x) => x.level);
  assert.deepEqual(levels('Easy'), []);
  assert.deepEqual(levels('Medium'), ['Medium']);
  assert.deepEqual(levels('Expert'), ['Medium', 'Hard', 'Expert'], 'someone who starts at the top hears it all');
  assert.deepEqual(levels('Hard', ['Medium', 'Expert']), ['Hard']);
  assert.deepEqual(levels('Hard', ['Medium', 'Hard']), []);
});

test('and it is true of every puzzle', () => {
  // Made before every word had been judged, with a word or two that turned out to be rare.
  const old: string[] = [];
  for (const p of [...puzzles, ...experts]) {
    // Played before there was a rule.
    if (p.id >= '2026-12-17' && p.id <= '2026-12-29') continue;
    const has = {
      rare: p.words.some((w) => w.vocab && rarityOf(w.vocab) === 'Rare'),
      phrase: p.words.some((w) => w.phrase?.includes(' ')),
      arcane: p.words.some((w) => w.arcane),
    };
    const rule = {
      Easy: { rare: has.rare, phrase: false, arcane: false },
      Medium: { rare: true, phrase: false, arcane: false },
      Hard: { rare: has.rare, phrase: true, arcane: false },
      Expert: { rare: has.rare, phrase: has.phrase, arcane: true },
    }[p.difficulty];
    assert.deepEqual(has, rule, `${p.id}, ${p.difficulty}`);
    if (p.difficulty === 'Easy' && has.rare) old.push(p.id);
  }
  assert.ok(old.length <= 16, `no more of them: ${old}`);
});

test('a word too long to be an answer teaches as the clue to a short one', () => {
  const one = { ...corpus, starters: [{ g: 'CATAPETAR', f: ['CAT'], v: { APE: 'UNSCRUPULOUS' } }],
    clues: { ...corpus.clues, CAT: 'x', APE: 'y', TAR: 'z' }, sat: { UNSCRUPULOUS: ['without morals', 'Shady'] }, phrases: {} } as PackedCorpus;
  const w = unpackStarter(one, 0).words.find((x) => x.answer === 'APE')!;
  assert.deepEqual([w.clue, w.vocab, w.isSATVocab, w.altClue, w.phrase], ['Unscrupulous', 'UNSCRUPULOUS', true, 'without morals', 'APE']);
});

test('a clue that is vocabulary itself is offered, but only the answer counts', () => {
  const one = { ...corpus, starters: [{ g: 'CATAPETAR', f: ['CAT'], k: { APE: 'Brusque' } }], forms: {}, phrases: {},
    clues: { ...corpus.clues, CAT: 'x', APE: 'y', TAR: 'z' }, sat: { APE: ['m', 'n'] }, clueWords: { BRUSQUE: 'short and blunt' } } as PackedCorpus;
  const words = unpackStarter(one, 0).words;
  assert.deepEqual(words.find((w) => w.answer === 'APE')!.clueVocab, { word: 'BRUSQUE', definition: 'short and blunt' });
  assert.deepEqual(words.filter((w) => w.isSATVocab).map((w) => w.vocab), ['APE']);
  // One clue, one word, everywhere.
  each((p) => p.words.forEach((w) => assert.ok(!w.clueVocab || (w.isSATVocab && w.clueVocab.word !== w.vocab), w.answer)));
  assert.ok(puzzles.some((p) => p.words.some((w) => w.clueVocab)));
});

test('a word once taught keeps all that a collection shows of it', () => {
  // GILT's puzzle has been replaced, and it was collected before that.
  const now = new Set(puzzles.flatMap((p) => p.words.map((w) => w.vocab)));
  const past = Object.keys(corpus.sat).filter((w) => !now.has(w));
  assert.ok(past.length > 200);
  for (const w of past) assert.ok(corpus.sat[w][0] && rarityOf(w), w);
  assert.ok(past.filter((w) => corpus.context![w]).length > past.length * 0.85);
});

test('a vocabulary clue earns its word in whatever form it is written', () => {
  const one = { ...corpus, starters: [{ g: 'CATAPETAR', f: ['CAT'], k: { APE: 'Vessels' }, v: { APE: 'VESSEL' } }], phrases: {} } as PackedCorpus;
  const w = unpackStarter(one, 0).words.find((x) => x.answer === 'APE')!;
  assert.deepEqual([w.clue, w.vocab, w.isSATVocab], ['Vessels', 'VESSEL', true]);
  // Its meaning is the hint, unless the puzzle brings another, since that would say the answer.
  assert.equal(w.altClue, corpus.sat.VESSEL[0]);
  const told = { ...one, starters: [{ ...one.starters[0], h: { APE: 'Jungle swinger' } }] } as PackedCorpus;
  assert.equal(unpackStarter(told, 0).words.find((x) => x.answer === 'APE')!.altClue, 'Jungle swinger');
});

test('a clue that is a vocabulary word always earns one: itself, or the answer', () => {
  const taught = (clue: string) => {
    const k = clue.toUpperCase().replace(/[^A-Z]/g, '');
    return !/\s/.test(clue.trim()) && (corpus.sat[k] || corpus.sat[corpus.forms![k]]);
  };
  let seen = 0;
  each((p) => p.words.forEach((w) => {
    if (!taught(w.expertClue ?? w.clue)) return;
    seen += 1;
    assert.ok(w.isSATVocab, `${p.id}: ${w.expertClue ?? w.clue}`);
  }));
  assert.ok(seen > 40);
});

test('a hint is another way in, never the clue over again', () => {
  const said = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '');
  each((p) => p.words.forEach((w) => {
    if (w.altClue && !w.phrase) assert.notEqual(said(w.altClue), said(w.expertClue ?? w.clue), `${p.id}: ${w.answer}`);
  }));
  // The one a tester asked about.
  const irenic = experts.flatMap((p) => p.words).find((w) => w.answer === 'IRENIC')!;
  assert.deepEqual([irenic.expertClue, irenic.clue], ['Aiming at peace', 'Opposite of warlike']);
});

test('nothing marks out the arcane word of a puzzle until they ask for help with it', () => {
  let seen = 0;
  each((p) => {
    const tags = new Set(p.words.filter((w) => w.isSATVocab).map((w) => vocabTag(p, w, false)));
    assert.ok(tags.size <= 1, `${p.id}: ${[...tags]}`);
    p.words.filter((w) => w.arcane).forEach((w) => {
      seen += 1;
      assert.equal(vocabTag(p, w, false), '★ VOCAB WORD');
      assert.equal(vocabTag(p, w, true), '❖ ARCANE');
    });
    assert.ok(p.words.filter((w) => !w.isSATVocab).every((w) => vocabTag(p, w, true) === undefined));
  });
  assert.ok(seen >= 6);
});
