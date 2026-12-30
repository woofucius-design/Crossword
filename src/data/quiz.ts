import type { CollectedWord } from '@/types/models';
import { alsoFits, nearSynonyms, satDefinitions, wordInContext, wordInUse } from './puzzles';

export interface Question {
  word: string;
  definition: string;
  /** A sentence with _ where the word goes, or none when the question is what the
   *  word means. */
  sentence?: string;
  /** For that one, a sentence to read the word in, with _ for it. */
  use?: string;
  /** Nothing to choose from: type the word from its meaning. */
  recall?: boolean;
  /** Other words the meaning fits, which get another try. */
  also?: string[];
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
 * Wrong meanings for a word in a sentence. Any old ones won't do: little else would make
 * sense there, and a solver who never saw the word picked the right one 99 times in 100. So these
 * were chosen for the sentence, and others only make up the number.
 */
function wrongHere(
  tempting: string[], definition: string, asked: Set<string>, meant: Set<string>, others: () => string[],
): string[] {
  const meaning = new Map(satDefinitions());
  // One that is another question's answer would help with that, so it is a last resort.
  const chosen = shuffle(tempting)
    .flatMap((w) => (meaning.has(w) ? [{ d: meaning.get(w)!, spoils: asked.has(w) || meant.has(meaning.get(w)!) }] : []))
    .filter(({ d }) => d !== definition)
    .sort((a, b) => Number(a.spoils) - Number(b.spoils))
    .map(({ d }) => d);
  return [...new Set([...chosen, ...others()])].slice(0, 3);
}

/**
 * One question a word, in the order given, by how far along it is:
 *   up to Learning   pick what it means in a sentence, both the way the SAT asks
 *   Familiar         fill in the blank in another
 *   Strong           on to a puzzle, and nothing here, but for the few that no puzzle can
 *                    hold: those are typed from their meaning, which masters them
 * A mastered word that has faded gets a blank, as a light check.
 *
 * Never a meaning to match with one of four words: a player who knows three of
 * them can work out the fourth.
 */
export function buildQuestions(
  words: Pick<CollectedWord, 'word' | 'definition' | 'mastery'>[],
): Question[] {
  // None is a wrong choice for another: it would give one of them away.
  const asked = new Set(words.map((w) => w.word));
  // Nor is the meaning of one, which another word can share.
  const meant = new Set(words.map((w) => w.definition));
  const pool = satDefinitions().filter(([w, d]) => !asked.has(w) && !meant.has(d));
  return words.map(({ word, definition, mastery }) => {
    if (mastery === 'strong') return { word, definition, recall: true, also: alsoFits(word), options: [], correctIndex: -1 };
    const context = mastery === 'new' || mastery === 'learning' ? undefined : wordInContext(word);
    const [sentence, ...others] = context ?? [];
    const [use, ...tempting] = (!context && wordInUse(word)) || [];
    const answer = context ? word : definition;
    const wrong = context ? shuffle(others).sort((a, b) => Number(asked.has(a)) - Number(asked.has(b))).slice(0, 3)
      : wrongHere(tempting, definition, asked, meant, () => wrongDefinitions(word, definition, pool));
    const options = shuffle([answer, ...wrong]);
    return { word, definition, sentence, use, options, correctIndex: options.indexOf(answer) };
  });
}
