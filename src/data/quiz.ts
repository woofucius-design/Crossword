import { nearSynonyms, satDefinitions } from './puzzles';

export interface Question {
  word: string;
  options: string[];
  correctIndex: number;
}

const shuffle = <T,>(xs: T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** How a definition reads: an action, a thing, or neither. The odd one out in a
 *  list gives itself away. */
const form = (definition: string) =>
  /^to /.test(definition) ? 'action' : /^(a|an|the|one|someone|something) /.test(definition) ? 'thing' : 'other';

const COMMON = new Set(
  'about after also another because being before between especially from having into like made make making more most often other over person people place quality showing someone something state than that their them these thing things this those used very what when where which while with without'.split(' '),
);

/** The words that carry a definition's meaning, cut short so that "excite" and
 *  "excitement" match. */
const gist = (definition: string) =>
  (definition.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !COMMON.has(w)).map((w) => w.slice(0, 5));

/**
 * Three wrong definitions for a word, from every SAT word in the app. A short
 * list would soon be recognized and ruled out. Any that could pass for right
 * are left out: near-synonyms, relatives, and ones that share a key word.
 */
export function wrongDefinitions(
  word: string,
  definition: string,
  pool: [word: string, definition: string][] = satDefinitions(),
  count = 3,
): string[] {
  const about = new Set(gist(definition));
  const fair = shuffle(pool).filter(
    ([w, d]) =>
      d !== definition &&
      w.slice(0, 5) !== word.slice(0, 5) &&
      !nearSynonyms(w, word) &&
      !gist(d).some((g) => about.has(g)),
  );
  const alike = fair.filter(([, d]) => form(d) === form(definition));
  return [...new Set([...alike, ...fair].map(([, d]) => d))].slice(0, count);
}

/**
 * One question a word: its meaning, among others. Never the other way round.
 * Given a meaning and four words, a player who knows three of them can work out
 * the fourth. Naming a word from its meaning is what mastery rounds are for,
 * where there is nothing to choose from.
 */
export function buildQuestions(words: { word: string; definition: string }[]): Question[] {
  return shuffle(words).map(({ word, definition }) => {
    const options = shuffle([definition, ...wrongDefinitions(word, definition)]);
    return { word, options, correctIndex: options.indexOf(definition) };
  });
}
