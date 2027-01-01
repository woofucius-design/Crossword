import type { Puzzle } from '@/types/models';
import {
  addDays,
  addPack,
  bonusId,
  daysBetween,
  expertId,
  extraId,
  isDate,
  starterId,
  unpackBonus,
  unpackDaily,
  unpackExpert,
  unpackStarter,
  unpackExtra,
  unpackPool,
  unpackBought,
  packOf,
  type BoughtPuzzle,
  poolId,
  type PackedPool,
  type ExtraPack,
  type PackedCorpus,
} from './corpus';
import { localISODate } from './dates';
import { isBuilt, unpackBuilt, type About } from './built';

/**
 * The whole corpus ships inside the binary: no backend, no per-request cost,
 * and every puzzle works offline. `require`d on first use so the parse never
 * delays startup, and each puzzle is unpacked only when something asks for it.
 */
let corpus: PackedCorpus | null = null;
const unpacked = new Map<string, Puzzle>();
let bought: ExtraPack | undefined;

/** Puts the puzzles this player paid for beside the app's own. */
export function stockWith(puzzles: Record<string, BoughtPuzzle>): void {
  bought = Object.keys(puzzles).length > 0 ? packOf(puzzles) : undefined;
  corpus = null;
  unpacked.clear();
}

/** Whether a puzzle is one that is sold, so that not everyone can open it. */
export const isBought = (id: string): boolean => !!load().bought?.[id];

function load(): PackedCorpus {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  if (!corpus) {
    corpus = require('./corpus.json') as PackedCorpus;
    // Puzzles to be sold can't ship in the app, or in this repository: both are
    // public. A private preview hands one in like this. Bought ones come from the server.
    const pack = (globalThis as { __EXTRA_PACK?: ExtraPack }).__EXTRA_PACK ?? bought;
    if (pack) corpus = addPack(corpus, pack);
  }
  return corpus;
}

/**
 * Id of the puzzle of the day, the same for every player. The corpus is
 * finite: once the calendar runs past the last puzzle this holds at the
 * newest one rather than showing an empty screen.
 */
export function dailyId(today: string = localISODate()): string {
  const { anchor, puzzles } = load();
  const last = addDays(anchor, puzzles.length - 1);
  if (today < anchor) return anchor;
  return today > last ? last : today;
}

export function starterIds(): string[] {
  return load().starters.map((_, i) => starterId(i));
}

/** Every bonus pack, as the ids of its puzzles. */
export function packs(): string[][] {
  return load().bonus.map((pack, p) => pack.map((_, i) => bonusId(p, i)));
}

export function expertIds(): string[] {
  return (load().experts ?? []).map((_, i) => expertId(i));
}

/** A pack from outside the app, if there is one. */
export function extraPack(): { name: string; about: string; ids: string[] } | undefined {
  const { extra } = load();
  return extra && { name: extra.name, about: extra.about, ids: extra.puzzles.map((_, i) => extraId(i)) };
}

/** What packs can be drawn from. None in the public app yet. */
export const pools = (): PackedPool[] => load().pools ?? [];

/** Where a pool puzzle sits, or undefined for any other id. */
function poolAt(id: string): { key: string; index: number } | undefined {
  for (const { key, puzzles } of pools()) {
    const index = puzzles.findIndex((_, i) => poolId(key, i) === id);
    if (index >= 0) return { key, index };
  }
  return undefined;
}

const extraIds = (): string[] => extraPack()?.ids ?? [];

/** Where a bonus puzzle sits, or undefined for any other id. */
function bonusAt(id: string): { pack: number; index: number } | undefined {
  const pack = packs().findIndex((ids) => ids.includes(id));
  return pack < 0 ? undefined : { pack, index: packs()[pack].indexOf(id) };
}

/** How long a shared link keeps working after its day. */
const LINK_DAYS = 7;

/**
 * Which puzzle a link should open. Starters always do, and so does any daily
 * the player owns. A bonus puzzle does too: a friend sharing one is a gift,
 * even to someone who hasn't opened that pack. Beyond that a link is an invitation to a recent puzzle, or
 * to tomorrow's when a friend's time zone is ahead, not a way into the archive.
 */
export function openableId(
  id: string,
  bank: string[],
  today: string = dailyId(),
): { id: string; expired: boolean } {
  if (builtPuzzle(id) || starterIds().includes(id) || bonusAt(id) || expertIds().includes(id) || extraIds().includes(id) || poolAt(id) || isBought(id) || bank.includes(id)) {
    return { id, expired: false };
  }
  const { anchor } = load();
  if (!isDate(id) || id < anchor) return { id: today, expired: false };
  const recent = id >= addDays(today, -LINK_DAYS) && id <= addDays(today, 1);
  return recent ? { id, expired: false } : { id: today, expired: id < today };
}

/**
 * Ids come from the URL as well as from the app, so anything malformed, out
 * of range or more than a day ahead resolves to today's puzzle.
 */
export function getPuzzle(id: string): Puzzle {
  const built = builtPuzzle(id);
  if (built) return built;
  const c = load();
  const starter = starterIds().indexOf(id);
  const bonus = bonusAt(id);
  const expert = expertIds().indexOf(id);
  const extra = extraIds().indexOf(id);
  const pool = poolAt(id);
  const paid = isBought(id);
  const today = dailyId();
  // A friend whose clock is ahead can share tomorrow's.
  const lastOpen = dailyId(addDays(today, 1));
  const known =
    starter >= 0 || !!bonus || expert >= 0 || extra >= 0 || !!pool || paid || (isDate(id) && id >= c.anchor && id <= lastOpen);
  const key = known ? id : today;
  let puzzle = unpacked.get(key);
  if (!puzzle) {
    puzzle = paid
      ? unpackBought(c, id)
      : pool
      ? unpackPool(c, pool.key, pool.index)
      : extra >= 0
      ? unpackExtra(c, extra)
      : expert >= 0
      ? unpackExpert(c, expert)
      : bonus
      ? unpackBonus(c, bonus.pack, bonus.index)
      : starter >= 0
      ? unpackStarter(c, starter)
      : unpackDaily(c, daysBetween(c.anchor, key));
    unpacked.set(key, puzzle);
  }
  return puzzle;
}

/** What there is to say of a word in a built puzzle. */
export function aboutWord(word: string): About {
  const c = load();
  const sat = c.sat[word];
  return {
    // Not from a phrase or another form of a word, whose clue would be for that.
    clues: c.phrases?.[word] || c.forms?.[word] ? [] : [c.clues[word], sat?.[1]],
    definition: sat?.[0],
    level: wordLevel(word),
    arcane: isArcane(word) || undefined,
    fair: c.fair?.[word],
  };
}

/** A puzzle made on a device, from its id alone. */
function builtPuzzle(id: string): Puzzle | undefined {
  if (!isBuilt(id)) return undefined;
  const had = unpacked.get(id);
  if (had) return had;
  const puzzle = unpackBuilt(id, aboutWord);
  if (puzzle) unpacked.set(id, puzzle);
  return puzzle;
}

/** Whether a word is one the app still teaches: puzzles come and go. */
export const isTaught = (word: string): boolean => word in load().sat;

/** How hard an SAT word is, 2 to 5. See PuzzleWord.level. */
export const wordLevel = (word: string): number => load().levels?.[word] ?? 2;

/** Whether it was taught once but no longer counts. */
export const isDropped = (word: string): boolean => !!load().dropped?.includes(word);

/** Whether a word is from beyond the SAT: a trophy, never homework. */
export const isArcane = (word: string): boolean => !!load().arcane?.includes(word);

/** Every SAT word in the app with its definition. */
export const satDefinitions = (): [word: string, definition: string][] =>
  Object.entries(load().sat).map(([word, [definition]]) => [word, definition]);

/** A sentence with a blank for this word, and words that don't fit it. */
export const wordInContext = (word: string) => load().context?.[word];

/** A sentence that uses the word without explaining it, with _ in its place, then words
 *  whose meanings would make sense there and are wrong. */
export const wordInUse = (word: string) => load().use?.[word];


/** SAT words of the same family, ones the app teaches first. */
export function relativesOf(word: string): string[] {
  const all = load().related?.[word] ?? [];
  return [...all.filter(isTaught), ...all.filter((w) => !isTaught(w))];
}

/** An everyday word to remember this one by, and how they connect. */
export const hookFor = (word: string) => load().hooks?.[word];

/** One or two everyday words that mean nearly the same. */
export const likeWords = (word: string): string[] => load().like?.[word] ?? [];

/** Those of them that a text doesn't have already. */
export const freshLikes = (word: string, text: string): string[] => {
  const said = ` ${text.toLowerCase().replace(/[^a-z-]+/g, ' ')} `;
  return likeWords(word).filter((w) => !said.includes(` ${w} `));
};

/** Other SAT words that are close to this one, and what sets each apart from it. */
export function closeTo(word: string): Close[] {
  const apart = load().apart;
  // Sorted out once, and again when a pack brings more: a quiz asks this of every word.
  if (close?.from !== apart) {
    close = { from: apart, of: new Map() };
    for (const [pair, note] of Object.entries(apart ?? {})) {
      const [a, b] = pair.split(' ');
      for (const [x, y] of [[a, b], [b, a]]) close.of.set(x, [...(close.of.get(x) ?? []), { word: y, note }]);
    }
  }
  return close!.of.get(word) ?? [];
}
interface Close { word: string; note: string }
let close: { from: unknown; of: Map<string, Close[]> } | undefined;

/** Whether two are like the same everyday word: ABHOR and LOATHE, hate. Too loose to rule out a wrong
 *  answer someone chose, but reason enough not to pick one by chance. */
export const shareLike = (a: string, b: string): boolean => likeWords(a).some((w) => likeWords(b).includes(w));

/** Whether two SAT words mean nearly the same, so a quiz can't ask which. */
export function nearSynonyms(a: string, b: string): boolean {
  return relativesOf(a).includes(b) || closeTo(a).some((c) => c.word === b) || (load().synonyms ?? []).some((group) => group.includes(a) && group.includes(b));
}

const SIZE_NAMES: Record<number, string> = { 7: 'Mini', 9: 'Quick', 11: 'Classic', 15: 'Big' };

/** "Mini 7×7". */
export function sizeLabel(p: Puzzle): string {
  if (p.size.rows !== p.size.cols) return `Wide ${dims(p)}`;
  const n = p.size.cols;
  return `${SIZE_NAMES[n] ?? ''} ${n}×${n}`.trim();
}

/** "9×9". */
export const dims = (p: Puzzle): string => `${p.size.cols}×${p.size.rows}`;

/** What tells a puzzle apart once its difficulty and size have been said, as they are
 *  on the puzzle's own screen: "Starter 2", or just "#5". */
export const tagOf = (p: Puzzle): string =>
  p.kind === 'pool' || p.kind === 'expert'
    ? `#${p.number}`
    : p.name.replace(new RegExp(`^${p.difficulty} `), '');

/** Whether it is played with Expert clues: the Expert shelf. */
export const hasExpert = (p: Puzzle): boolean => p.words.every((w) => !!w.expertClue);

export function satCount(p: Puzzle): number {
  return p.words.filter((w) => w.isSATVocab && !w.arcane).length;
}

/** The words it teaches, those beyond the SAT too, each once and in its own form. */
export const vocabIn = (p: Puzzle): string[] => [...new Set(p.words.flatMap((w) => (w.isSATVocab && w.vocab ? [w.vocab] : [])))];

/** The starter to offer next: the first one not solved yet. */
export function nextStarter(solved: Set<string>): string | undefined {
  return starterIds().find((id) => !solved.has(id));
}

/** The next bonus puzzle from the packs opened so far. */
export function nextBonus(solved: Set<string>, open: number): string | undefined {
  return packs().slice(0, open).flat().find((id) => !solved.has(id));
}

/**
 * What to offer after a puzzle. A pack leads into its own next puzzle; then
 * comes today's daily, then whatever else is open.
 */
export function nextUp(
  solved: Set<string>,
  open: number,
  after?: Puzzle['kind'],
  today: string = dailyId(),
  /** The puzzles of the pack just played from, if it was a drawn one. */
  pack: string[] = [],
): string | undefined {
  const starter = nextStarter(solved);
  const bonus = nextBonus(solved, open);
  const rest = pack.find((id) => !solved.has(id));
  if (after === 'pool' && rest) return rest;
  if (after === 'starter' && starter) return starter;
  if (after === 'bonus' && bonus) return bonus;
  return !solved.has(today) ? today : starter ?? bonus;
}

/** Tomorrow's daily, for a glimpse once today's is done. */
export function tomorrowsPuzzle(today: string = dailyId()): Puzzle | undefined {
  const id = dailyId(addDays(today, 1));
  return id === today ? undefined : getPuzzle(id);
}
