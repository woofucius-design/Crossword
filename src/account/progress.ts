import type {
  CollectedWord,
  DrawnPack,
  PuzzleCompletion,
  SavedGame,
  UserProfile,
} from '@/types/models';

/**
 * What an account keeps: everything a player earned, nothing about their
 * device. Settings stay local, since a laptop and a phone rightly differ.
 */
export interface Progress {
  profile: UserProfile;
  onboarded: boolean;
  collectedWords: CollectedWord[];
  completions: PuzzleCompletion[];
  bank: string[];
  reviewLog: Record<string, number>;
  /** Bonus packs opened. They stay open if a mastered word later slips. */
  packs: number;
  /** Packs drawn from a pool, first to last. */
  drawn: DrawnPack[];
  /** Vocabulary met in built puzzles, and when. Missing from accounts older than those. */
  met?: Record<string, string>;
  /** Unfinished puzzles, by id. Only on the way to and from the server: here each is
   *  stored by itself. See data/savedGames.ts. */
  games?: Games;
}

/** A puzzle left part way, or without `game`, word that it was finished or cleared:
 *  another device still has its copy, and has to be told. */
export interface KeptGame {
  at: number;
  game?: SavedGame;
}
export type Games = Record<string, KeptGame>;

/** Long enough for every device to have heard, and for anyone to come back to a puzzle. */
const KEEP_GAMES = 60 * 86_400_000;
const MOST_GAMES = 40;

/**
 * Whichever copy of a puzzle was played last. The two aren't combined: letters rubbed
 * out on one device would come back from the other.
 */
export function mergeGames(a: Games = {}, b: Games = {}, now = Date.now()): Games {
  const all = [...new Set([...Object.keys(a), ...Object.keys(b)])].map((id): [string, KeptGame] => [
    id, a[id] && b[id] ? pick(a[id], b[id], (g) => g.at, (g) => g) : a[id] ?? b[id],
  ]);
  return Object.fromEntries(
    all.filter(([, g]) => now - g.at < KEEP_GAMES).sort((x, y) => y[1].at - x[1].at || (x[0] < y[0] ? -1 : 1)).slice(0, MOST_GAMES),
  );
}

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) || 0 : 0);

function byKey<T>(a: T[], b: T[], key: (x: T) => string, join: (x: T, y: T) => T): T[] {
  const out = new Map<string, T>();
  for (const x of [...a, ...b]) {
    const seen = out.get(key(x));
    out.set(key(x), seen ? join(seen, x) : x);
  }
  return [...out.values()];
}

/**
 * Whichever is later, and on an exact tie whichever sorts first. Ties need a
 * rule both devices share: if each preferred its own copy, they would
 * overwrite one another on every sync, forever.
 */
function pick<T>(a: T, b: T, when: (x: T) => number, look: (x: T) => unknown): T {
  const gap = when(b) - when(a);
  if (gap !== 0) return gap > 0 ? b : a;
  return canonical(look(b)) < canonical(look(a)) ? b : a;
}

const TIER: CollectedWord['mastery'][] = ['new', 'learning', 'familiar', 'strong', 'mastered'];

/** A word mastered on sight, the first time it was met, was put to the test then. Said
 *  outright, so that it holds its own against a copy a quiz has asked about. */
const tested = (w: CollectedWord): CollectedWord =>
  w.mastery === 'mastered' && !w.lastReviewAt ? { ...w, lastReviewAt: w.collectedAt } : w;

/**
 * Which copy says how well a word is known: the one tested later, even if that went badly.
 * Of two never tested since they were met, the higher: someone who plays logged out
 * and then logs in shouldn't lose by it, as a solve never lowers a word.
 */
const better = (a: CollectedWord, b: CollectedWord): CollectedWord => {
  const gap = time(b.lastReviewAt) - time(a.lastReviewAt) || TIER.indexOf(b.mastery) - TIER.indexOf(a.mastery);
  return gap !== 0 ? (gap > 0 ? b : a) : pick(a, b, () => 0, (w) => w.retention);
};

/** Either device may have met it first. */
function joinWord(a: CollectedWord, b: CollectedWord): CollectedWord {
  const reviewed = better(a, b);
  const met = pick(a, b, (w) => -time(w.collectedAt), (w) => w.puzzleId);
  const seen = pick(a, b, (w) => time(w.seenAt), (w) => w.seenAt);
  const latest = pick(a, b, (w) => Math.max(time(w.lastReviewAt), time(w.seenAt)), (w) => [w.doubt, w.shaky]);
  return {
    ...reviewed,
    seenAt: seen.seenAt,
    missed: a.missed || b.missed,
    doubt: latest.doubt,
    shaky: latest.shaky,
    // Left out while nobody has said, so that nothing new is nothing to save.
    ...(a.knew || b.knew ? { knew: pick(a, b, (w) => time(w.knew?.at), (w) => w.knew).knew } : {}),
    collectedAt: met.collectedAt,
    puzzleId: met.puzzleId,
    reviewCount: Math.max(a.reviewCount, b.reviewCount),
  };
}

/** The first solve is the result; every day it was solved on still counts
 *  towards the streak. */
function joinSolve(a: PuzzleCompletion, b: PuzzleCompletion): PuzzleCompletion {
  const first = pick(a, b, (c) => -time(c.completedAt), (c) => ({
    ...c, days: null, rescued: null,
  }));
  return {
    ...first,
    rescued: a.rescued ?? b.rescued,
    days: [...new Set([...(a.days ?? []), ...(b.days ?? [])])].sort(),
  };
}

/**
 * Combines progress from two devices. Order doesn't matter and repeating it
 * changes nothing, so it is safe to run on every sync, in any sequence, with
 * no record of who had what. Nothing is ever removed.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  // Only a profile someone filled in has anything to say.
  const { profile } = pick(
    a, b, (p) => (p.onboarded ? 1 + time(p.profile.updatedAt) : 0), (p) => p.profile,
  );

  const games = mergeGames(a.games, b.games);
  const met = [...new Set([...Object.keys(a.met ?? {}), ...Object.keys(b.met ?? {})])].sort()
    .map((w): [string, string] => [w, [a.met?.[w] ?? '', b.met?.[w] ?? ''].sort((x, y) => time(y) - time(x) || (x < y ? -1 : 1))[0]]);
  const days = new Set([...Object.keys(a.reviewLog), ...Object.keys(b.reviewLog)]);
  return {
    profile,
    packs: Math.max(a.packs, b.packs),
    drawn: byKey(a.drawn, b.drawn, (d) => `${d.at} ${d.pool}`, (x, y) => (canonical(y) < canonical(x) ? y : x)).sort(
      (x, y) => time(x.at) - time(y.at) || (x.pool < y.pool ? -1 : 1),
    ),
    onboarded: a.onboarded || b.onboarded,
    collectedWords: byKey(a.collectedWords.map(tested), b.collectedWords.map(tested), (w) => w.word, joinWord).sort(
      (x, y) => time(y.collectedAt) - time(x.collectedAt) || (x.word < y.word ? -1 : 1),
    ),
    completions: byKey(a.completions, b.completions, (c) => c.puzzleId, joinSolve).sort(
      (x, y) => time(y.completedAt) - time(x.completedAt) || (x.puzzleId < y.puzzleId ? -1 : 1),
    ),
    bank: [...new Set([...a.bank, ...b.bank])].sort().reverse(),
    // The larger count, not the sum: after the first sync both sides hold the
    // same reviews, and adding would double them every time.
    reviewLog: Object.fromEntries(
      [...days].sort().map((d) => [d, Math.max(a.reviewLog[d] ?? 0, b.reviewLog[d] ?? 0)]),
    ),
    ...(Object.keys(games).length > 0 ? { games } : {}),
    ...(met.length > 0 ? { met: Object.fromEntries(met) } : {}),
  };
}

/** Order-independent text form. Postgres reorders the keys of what it stores. */
export function canonical(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map((v) => canonical(v ?? null)).join()}]`;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join()}}`;
  }
  return JSON.stringify(x ?? null);
}

/** Progress read back from the server, with anything malformed left out. */
export function parseProgress(x: unknown, fallback: Progress): Progress {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Progress>;
  const list = <T>(v: unknown, ok: (i: T) => boolean): T[] =>
    Array.isArray(v) ? (v as T[]).filter((i) => i && ok(i)) : [];
  return {
    profile: o.profile?.username ? o.profile : fallback.profile,
    onboarded: o.onboarded === true && !!o.profile?.username,
    collectedWords: list<CollectedWord>(
      o.collectedWords, (w) => typeof w.word === 'string' && !!time(w.collectedAt),
    ),
    completions: list<PuzzleCompletion>(
      o.completions, (c) => typeof c.puzzleId === 'string' && !!time(c.completedAt),
    ),
    packs: typeof o.packs === 'number' ? o.packs : 0,
    drawn: list<DrawnPack>(o.drawn, (d) => typeof d.pool === 'string' && Array.isArray(d.ids) && !!time(d.at)),
    bank: list<string>(o.bank, (d) => typeof d === 'string'),
    reviewLog: Object.fromEntries(
      Object.entries(o.reviewLog ?? {}).filter(([, n]) => typeof n === 'number'),
    ),
    met: Object.fromEntries(Object.entries(o.met ?? {}).filter(([, at]) => typeof at === 'string' && !!time(at))),
    games: Object.fromEntries(
      Object.entries(o.games ?? {}).filter(
        ([, g]) => typeof g?.at === 'number' && (!g.game || (typeof g.game.letters === 'object' && Array.isArray(g.game.known))),
      ),
    ),
  };
}
