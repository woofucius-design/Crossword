import type {
  CollectedWord,
  DrawnPack,
  PuzzleCompletion,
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

/** The later review decides how well a word is known; either device may have
 *  met it first. */
function joinWord(a: CollectedWord, b: CollectedWord): CollectedWord {
  const reviewed = pick(a, b, (w) => time(w.lastReviewAt), (w) => [w.mastery, w.retention]);
  const met = pick(a, b, (w) => -time(w.collectedAt), (w) => w.puzzleId);
  const seen = pick(a, b, (w) => time(w.seenAt), (w) => w.seenAt);
  const latest = pick(a, b, (w) => Math.max(time(w.lastReviewAt), time(w.seenAt)), (w) => w.doubt);
  return {
    ...reviewed,
    seenAt: seen.seenAt,
    missed: a.missed || b.missed,
    doubt: latest.doubt,
    collectedAt: met.collectedAt,
    puzzleId: met.puzzleId,
    reviewCount: Math.max(a.reviewCount, b.reviewCount),
  };
}

/** The first solve is the result; every day it was solved on still counts
 *  towards the streak. */
function joinSolve(a: PuzzleCompletion, b: PuzzleCompletion): PuzzleCompletion {
  const first = pick(a, b, (c) => -time(c.completedAt), (c) => ({
    ...c, days: null, expertSeconds: null, rescued: null,
  }));
  const expert = [a.expertSeconds, b.expertSeconds].filter((n) => n !== undefined) as number[];
  return {
    ...first,
    rescued: a.rescued ?? b.rescued,
    expertSeconds: expert.length > 0 ? Math.min(...expert) : undefined,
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

  const days = new Set([...Object.keys(a.reviewLog), ...Object.keys(b.reviewLog)]);
  return {
    profile,
    packs: Math.max(a.packs, b.packs),
    drawn: byKey(a.drawn, b.drawn, (d) => `${d.at} ${d.pool}`, (x, y) => (canonical(y) < canonical(x) ? y : x)).sort(
      (x, y) => time(x.at) - time(y.at) || (x.pool < y.pool ? -1 : 1),
    ),
    onboarded: a.onboarded || b.onboarded,
    collectedWords: byKey(a.collectedWords, b.collectedWords, (w) => w.word, joinWord).sort(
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
  };
}
