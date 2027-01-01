import type { Evidence, MasteryTier, Puzzle, PuzzleWord, Solve } from '@/types/models';
import { chanceSince, patternOf } from './vocabFirst';
import { isWordCorrect, isWordFilled, keyOf, wordAt, wordCells, type Cursor, type Letters } from './logic';

/**
 * How well a player knew a word, read from how they filled it in.
 *
 * Time is left out on purpose: it mostly measures interruptions. What counts
 * is how much of the word they supplied while on its own clue, how often they
 * had to come back to that clue, and whether they first put in something
 * wrong. None of it may be shown before a word is confirmed.
 */
export const noEvidence = (): Evidence => ({ via: {}, looks: {}, missed: [], helped: [] });

const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

/** One look: the player paused on a clue, or typed into it. Coming back
 *  counts again only after looking at another. With `brought`, it is the app that brings
 *  them back, so a look counts only if there was a real new chance at the word: letters
 *  from its crossings that weren't there at the last look that did. */
export function lookAt(
  e: Evidence,
  word: PuzzleWord,
  letters: Letters,
  last: string | null,
  brought = false,
): Evidence {
  // Off to another clue with a letter wrong: that was no typo.
  if (e.typo && e.typo.id !== word.id) e = { ...e, typo: undefined };
  if (last === word.id || isWordFilled(word, letters)) return e;
  const now = patternOf(word, letters);
  if (brought && e.looks[word.id]) {
    // Their own letters are no news to them.
    const given = wordCells(word).map((c, i) => (e.via[keyOf(c)] === word.direction ? '.' : now[i])).join('');
    if (chanceSince(e.at?.[word.id] ?? now, given) !== 'real') return e;
  }
  const looks = { ...e.looks, [word.id]: (e.looks[word.id] ?? 0) + 1 };
  const early = !e.looks[word.id] && wordCells(word).every((c) => !letters[keyOf(c)]);
  const at = { ...e.at, [word.id]: now };
  return early ? { ...e, looks, at, early: add(e.early ?? [], word.id) } : { ...e, looks, at };
}

/** Too short to misspell: one letter off is another word. */
const SPELLABLE = 6;

/** Long enough to be known by its consonants: CARNEVOURUS is CARNIVOROUS, three letters off. */
const BY_EAR = 8;
const consonants = (w: string) => w.replace(/[AEIOUY]/g, '');
/** With the consonants of another word, but words themselves. Writing one is no slip. */
const OTHER_WORDS = new Set(
  ('ANTIDOTE ANTEDATE INGENUOUS INGENIOUS IMMANENT IMMINENT PRESCRIBE PROSCRIBE CONFIDANT CONFIDENT PRINCIPAL PRINCIPLE ' +
    'VORACITY VERACITY TREATISE TREATIES TORTOISE TORTUOUS CORPUSCULAR CREPUSCULAR FACTITIOUS FICTITIOUS POSTURAL PASTORAL ' +
    'RECIPROCITY RECIPROCATE LIQUIDITY LIQUIDATE CAUSELESS CEASELESS DETRIMENT DETERMENT PROSECUTE PERSECUTE').split(' '),
);
const byEar = (written: string, word: string) =>
  word.length >= BY_EAR && written !== word && written[0] === word[0] && !OTHER_WORDS.has(written) &&
  consonants(written) === consonants(word);

/** The same word misspelled: one letter wrong, two side by side swapped, or in a long one, only
 *  the vowels off. ACCENDANT for ASCENDANT was known. */
function misspells(written: string, word: string): boolean {
  if (written.length !== word.length || word.length < SPELLABLE || written.includes(' ')) return false;
  if (byEar(written, word)) return true;
  const off = [...word].flatMap((ch, i) => (written[i] === ch ? [] : [i]));
  const [a, b] = off;
  return (
    off.length === 1 ||
    (off.length === 2 && b === a + 1 && written[a] === word[b] && written[b] === word[a])
  );
}

const written = (w: PuzzleWord, letters: Letters) =>
  wordCells(w).map((c) => letters[keyOf(c)] ?? ' ').join('');

/** Letters that are easily taken for each other by ear. */
const SOUNDS = ['AEIOUY', 'CSZ', 'CKQ', 'GJ'];

/** One wrong letter that sounds right: ECSTACY. */
const soundsRight = (now: string, word: string) => {
  const off = [...word].findIndex((ch, i) => now[i] !== ch);
  return (
    now.slice(off + 1) === word.slice(off + 1) &&
    SOUNDS.some((s) => s.includes(now[off]) && s.includes(word[off]))
  );
};

/** How a word was spelled for a while, if it was a mistake people make by ear: NECTER. One letter
 *  of another word, as in MEDIAN for MEDIAL, is no matter of spelling. */
export function misspelledAs(w: PuzzleWord, e: Evidence): string | undefined {
  const was = e.fair?.[w.id];
  return was && misspells(was, w.answer) && (soundsRight(was, w.answer) || byEar(was, w.answer)) ? was : undefined;
}

const KEYS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const keyAt = (ch: string) => {
  const row = KEYS.findIndex((r) => r.includes(ch));
  return { row, x: KEYS[row].indexOf(ch) + row / 2 };
};
/** One letter off, and it is next to the right one on the keyboard: a finger slipped. Not in a
 *  very short word, where BAG for BAT is a change of mind. */
function fatFinger(now: string, word: string): boolean {
  const off = [...word].flatMap((ch, i) => (now[i] === ch ? [] : [i]));
  if (word.length < 5 || off.length !== 1 || !/^[A-Z]+$/.test(now + word)) return false;
  const [a, b] = [keyAt(now[off[0]]), keyAt(word[off[0]])];
  return Math.abs(a.row - b.row) <= 1 && Math.abs(a.x - b.x) <= 1;
}

/** A slip in a word the player knew: one they mostly put in themselves, or one
 *  misspelled the way people do. Any other odd letter among the crossings may be
 *  a guess. */
const isSlip = (p: Puzzle, w: PuzzleWord, letters: Letters, e: Evidence) => {
  const now = written(w, letters);
  return (
    misspells(now, w.answer) &&
    (soundsRight(now, w.answer) ||
      wordCells(w).filter(
        (c) => e.via[keyOf(c)] === w.direction && letters[keyOf(c)] === p.solution[c.row][c.col],
      ).length >= 3)
  );
};

/** A wrong letter belongs to the clue it was typed under, not the crossing. One
 *  left over from an answer that also fitted the clue is no mistake: BERATE for
 *  "Insult" shows the clue was understood, and it is typed over letter by letter. */
const ownMistake = (p: Puzzle, w: PuzzleWord, letters: Letters, e: Evidence) =>
  !isSlip(p, w, letters, e) &&
  wordCells(w).some((c, i) => {
    const k = keyOf(c);
    return (
      letters[k] &&
      e.via[k] === w.direction &&
      letters[k] !== p.solution[c.row][c.col] &&
      letters[k] !== e.fair?.[w.id]?.[i]
    );
  });

/** Letters typed under the word's own clue. */
const typedIn = (w: PuzzleWord, e: Evidence) =>
  wordCells(w).filter((c) => e.via[keyOf(c)] === w.direction).length;
const beganIt = (w: PuzzleWord, e: Evidence) => e.via[keyOf(wordCells(w)[0])] === w.direction;

/**
 * What a letter given is worth to someone looking for the word. We find words by how
 * they start, so the first is worth two others: a tester got 67% of four- and
 * five-letter answers at first look with only the first letter in, 66% with two
 * others, 46% with one other and 39% with none. With three letters it was 79% with
 * the first, 49% with another and 49% with none.
 */
const FIRST = 2;
/**
 * How much of a word the player has to put in for it to be one they know. The
 * letters given help them find a word, which isn't the same as knowing it: nobody
 * types the last three letters of a word they have never met, and most words are
 * ones they knew before the puzzle. Below half it may be a guess. With two letters
 * to go, one to seven everyday words fit; with one, hardly ever more than three.
 */
const KNOWN = 1 / 2;

/**
 * What the player had supplied and how often they had looked, as of the moment
 * the word was first right. Changing a letter afterwards and putting it back
 * from the crossing takes nothing away: they had already answered it.
 */
function credit(w: PuzzleWord, e: Evidence): { typed: number; looks: number | undefined; began: boolean } {
  const first = e.got?.[w.id];
  const began = beganIt(w, e);
  return first
    ? { typed: Math.max(first[0], typedIn(w, e)), looks: first[1], began: began || !!first[2] }
    : { typed: typedIn(w, e), looks: e.looks[w.id], began };
}

/** Letters the crossings had supplied by the time it was right. */
export const lettersGiven = (w: PuzzleWord, e: Evidence): number => w.length - credit(w, e).typed;

/** The same, with the first letter counted for what it is worth. */
export function helpHad(w: PuzzleWord, e: Evidence): number {
  const { typed, began } = credit(w, e);
  return w.length - typed + (began ? 0 : FIRST - 1);
}

/**
 * A word spelled out with the cursor pointing the wrong way: one letter, a tap on
 * the next square, one letter. Each lands in an answer that crosses the word and is
 * left unfinished, so it was for the word. Changes who the letters are credited to.
 */
function strung(p: Puzzle, e: Evidence, cur: Cursor, letters: Letters): Evidence {
  const key = keyOf(cur);
  const along = wordAt(p, cur, cur.direction);
  const other = cur.direction === 'across' ? 'down' : 'across';
  const last = e.last;
  // Typed straight after another letter of the same answer, it was for that answer.
  const run = !!along && !!last && last.key !== key && e.via[last.key] === cur.direction &&
    wordCells(along).some((c) => keyOf(c) === last.key);
  const usual = { ...e, last: { key, run } };
  // Either the crossing word at last, or, once the cursor was turned, this one.
  const word = [wordAt(p, cur, other), along].find(
    (w) =>
      w && last && !last.run && last.key !== key && e.via[last.key] !== undefined &&
      wordCells(w).some((c) => keyOf(c) === last.key) &&
      (e.via[last.key] !== w.direction || last.strung === w.id),
  );
  if (!word || !last) return usual;
  const [row, col] = last.key.split(',').map(Number);
  const passed = wordAt(p, { row, col }, word.direction === 'across' ? 'down' : 'across');
  // An answer finished with that letter was being answered.
  if (last.strung !== word.id && passed && isWordFilled(passed, letters)) return usual;
  const via = { ...e.via, [last.key]: word.direction };
  // The end of the word has no next letter to show what it was for.
  if (isWordFilled(word, letters)) via[key] = word.direction;
  return { ...e, via, last: { key, strung: word.id } };
}

/** After a letter goes in at `cur`. Retyping what is already there changes
 *  nothing: the crossing that supplied it still did. */
export function noteTyped(
  p: Puzzle,
  e: Evidence,
  cur: Cursor,
  before: Letters,
  letters: Letters,
): Evidence {
  const key = keyOf(cur);
  if (before[key] === letters[key]) return e;
  const next = strung(p, { ...e, via: { ...e.via, [key]: cur.direction } }, cur, letters);
  for (const d of ['across', 'down'] as const) {
    const x = wordAt(p, cur, d);
    if (x && !next.got?.[x.id] && isWordCorrect(x, letters)) {
      next.got = { ...next.got, [x.id]: [typedIn(x, next), next.looks[x.id] ?? 0, beganIt(x, next)] };
    }
  }
  const w = wordAt(p, cur, next.via[key]);
  if (!w) return next;
  const now = written(w, letters);
  const typo = e.typo?.id === w.id ? e.typo : undefined;
  next.typo = typo;
  // Put right before doing anything else, a typo never happened.
  if (typo && now === w.answer) {
    const { [w.id]: _, ...fair } = next.fair ?? {};
    return {
      ...next,
      typo: undefined,
      fair: typo.was ? { ...fair, [w.id]: typo.was } : fair,
      missed: typo.missed ? next.missed.filter((id) => id !== w.id) : next.missed,
    };
  }
  // Doubting a word once it was right takes nothing away: DEMONSTRATE, tried after REMONSTRATE.
  if (!next.got?.[w.id] && (isSlip(p, w, letters, next) || w.fair?.some((f) => f === now || misspells(now, f)))) {
    if (isSlip(p, w, letters, next)) next.typo = typo ?? { id: w.id, was: e.fair?.[w.id] };
    next.fair = { ...next.fair, [w.id]: now };
  }
  // Only a finished word is an answer. Slips fixed on the way don't count, and nor
  // does a word half typed over an old one, which is full all along.
  const cells = wordCells(w);
  const finished = isWordFilled(w, letters) && (!before[key] || key === keyOf(cells[cells.length - 1]));
  if (!finished || !ownMistake(p, w, letters, next)) return next;
  return {
    ...next,
    missed: add(next.missed, w.id),
    ...(!next.missed.includes(w.id) && fatFinger(now, w.answer) ? { typo: { id: w.id, was: e.fair?.[w.id], missed: true } } : {}),
  };
}

export function noteErased(e: Evidence, key: string): Evidence {
  const { [key]: _, ...via } = e.via;
  return { ...e, via };
}

/** After "Check my letters" has pointed out mistakes. */
export function noteChecked(p: Puzzle, e: Evidence, letters: Letters): Evidence {
  const missed = p.words
    .filter((w) => ownMistake(p, w, letters, e))
    .reduce((list, w) => add(list, w.id), e.missed);
  return { ...e, missed };
}

/** Revealed letters are nobody's work, and the clue they were asked on is one
 *  the player couldn't answer. */
export function noteRevealed(e: Evidence, word: PuzzleWord, keys: string[]): Evidence {
  const via = { ...e.via };
  for (const k of keys) delete via[k];
  return { ...e, via, helped: add(e.helped, word.id) };
}

/**
 * Whether at least half the answers are the player's own, which is what a streak asks of a
 * solve. Hints are fine, as many as it takes: only an answer they asked to see, in whole or for
 * a letter, or one that was all given is not theirs.
 */
export function mostlyTheirs(words: PuzzleWord[], helped: string[], revealed: string[]): boolean {
  const given = words.filter((w) => helped.includes(w.id) || wordCells(w).every((c) => revealed.includes(keyOf(c))));
  return given.length * 2 <= words.length;
}

const STEPS: Solve[] = ['struggled', 'partly', 'cold', 'sight'];

/** Real looks at a clue before it counts as trouble. After only one, the crossings
 *  simply got there first; coming back and still not having it is a struggle. */
const TROUBLE = 2;

/** Nobody guesses a long word with this much of it still missing, so having come back to
 *  its clue once takes nothing away: REMONSTRATE, with 2 of its 11 letters in. A short
 *  one can be tried out. */
const LONG = 8;
const NEARLY_ALL = 3 / 4;

/** What a word already Strong takes to be mastered other than on sight: this much of it their
 *  own. OBSTINATE, with O__TIN___ showing, was recognized more than it was recalled. */
const RECALLED = 2 / 3;

/** `aided` when the game was confirming words as they went in, which lets a
 *  player test guesses. `was` is the level of a word they had, which is what it has to prove. */
export function howSolved(w: PuzzleWord, e: Evidence, aided = false, was?: MasteryTier): Solve {
  if (e.helped.includes(w.id)) return 'revealed';
  const { typed, looks: seen, began } = credit(w, e);
  // Given the first letter, they were given more of the word.
  const own = typed / (w.length + (began ? 0 : FIRST - 1));
  const early = e.early?.includes(w.id) ? 1 : 0;
  const missed = e.missed.includes(w.id);
  const other = e.fair?.[w.id] !== undefined;
  // Trying a clue with nothing to go on is the hard way, and good practice. If
  // it doesn't come, that look is free: nobody should do better by not trying.
  // Nor does the look count that gave a good answer which wasn't this one, usually
  // the same look.
  const spare = early || (other ? 1 : 0);
  // Every letter came from another word, and the player never read its clue with
  // letters in. They weren't asked, so it says nothing, however long the word.
  if (own === 0 && (seen ?? 0) <= spare && !other && !missed) return 'crossings';
  const back = Math.max(1, (seen ?? 1) - spare);
  const known = own >= KNOWN && typed > 1;
  // Known the first time they worked on it; then on coming back once, or with less
  // of it their own; then with more trouble than that.
  let step =
    known && back <= (w.length >= LONG && own >= NEARLY_ALL ? 2 : 1) ? 3 : (known && back <= 2) || (own >= 1 / 3 && back <= 1) ? 2 : own >= 1 / 3 && back <= 3 ? 1 : 0;
  // Confirming words as they go in allows guessing, and a good answer that wasn't
  // this one means the crossings had a say.
  if (aided || other || missed) step = Math.min(step, 2);
  if (was === 'strong' && step === 2 && own < RECALLED) step = 1;
  // With CARNIVOROUS in, HERBIVOROUS is half given: known, maybe, but another puzzle has to say so.
  // `got` keeps the order they were solved in.
  const order = Object.keys(e.got ?? {});
  const at = order.indexOf(w.id);
  if (at > 0 && w.kin?.some((id) => order.slice(0, at).includes(id))) step = Math.min(step, was === 'strong' ? 1 : 2);
  const how = STEPS[Math.max(0, step - (missed ? 1 : 0))];
  // Not a struggle unless something shows it: a wrong answer, or coming back.
  return how === 'struggled' && !missed && back < TROUBLE ? 'helped' : how;
}
