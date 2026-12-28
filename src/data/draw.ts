import type { DrawnPack } from '@/types/models';
import { poolId, type PackedPool } from './corpus';
import { getPuzzle } from './puzzles';

/** Hands dealt, of which the one with the most new words is kept. */
const HANDS = 4;

const sizeOf = (pool: PackedPool, i: number) => Math.sqrt(pool.puzzles[i].g.length);

/** What is left of a pool for this player, by size. `had` is every puzzle they were
 *  given or have solved, however they came by it. */
function left(pool: PackedPool, had: Set<string>): Map<number, string[]> {
  const out = new Map<number, string[]>(Object.keys(pool.mix).map((n) => [Number(n), []]));
  pool.puzzles.forEach((_, i) => {
    const id = poolId(pool.key, i);
    if (!had.has(id)) out.get(sizeOf(pool, i))?.push(id);
  });
  return out;
}

/** Every puzzle a player was given or has solved, a friend's link included. */
export const puzzlesHad = (drawn: DrawnPack[], completions: { puzzleId: string }[]): Set<string> =>
  new Set([...drawn.flatMap((d) => d.ids), ...completions.map((c) => c.puzzleId)]);

/** How many more packs this player could get. Never offer one that can't be filled. */
export function packsLeft(pool: PackedPool, had: Set<string>): number {
  const rest = left(pool, had);
  return Math.min(...Object.entries(pool.mix).map(([n, k]) => Math.floor(rest.get(Number(n))!.length / k)));
}

function pick<T>(from: T[], k: number, random: () => number): T[] {
  const rest = [...from];
  return Array.from({ length: k }, () => rest.splice(Math.floor(random() * rest.length), 1)[0]);
}

/** Big ones spread out, each after some smaller: 9, 11, 11, 11, 15, then again. */
function order(bySize: [size: number, ids: string[]][]): string[] {
  const sizes = bySize.map(([n]) => n).sort((a, b) => a - b);
  const last = Math.max(1, sizes.length - 1);
  return bySize
    .flatMap(([n, ids]) => ids.map((id, i) => ({ id, n, at: (i + sizes.indexOf(n) / last) / ids.length })))
    .sort((a, b) => a.at - b.at || b.n - a.n)
    .map((x) => x.id);
}

/**
 * A pack of puzzles this player has never had, at random, with the same number of
 * each size every time. Of a few such hands it keeps the one with the most SAT words
 * that are new to them. That helps, but it isn't a promise: it can't always hold.
 *
 * This is for trying packs out. The ones that are sold are dealt by the database, the
 * same way: see deal_pack in supabase/migrations/003_packs.sql.
 */
export function drawPack(
  pool: PackedPool,
  had: Set<string>,
  words: Set<string>,
  now: Date = new Date(),
  random: () => number = Math.random,
): DrawnPack | undefined {
  if (packsLeft(pool, had) < 1) return undefined;
  const rest = left(pool, had);
  const deal = () =>
    order(Object.entries(pool.mix).map(([n, k]) => [Number(n), pick(rest.get(Number(n))!, k, random)]));
  const fresh = (ids: string[]) =>
    new Set(ids.flatMap((id) => getPuzzle(id).words.flatMap((w) => (w.vocab && !words.has(w.vocab) ? [w.vocab] : [])))).size;
  const hands = Array.from({ length: HANDS }, deal);
  const best = hands.reduce((a, b) => (fresh(b) > fresh(a) ? b : a));
  return { pool: pool.key, ids: best, at: now.toISOString() };
}

/** A pack drawn when packs were smaller, filled up to today's size. */
export function filledUp(d: DrawnPack, pool: PackedPool, had: Set<string>, random: () => number = Math.random): DrawnPack {
  const rest = left(pool, had);
  const extra = Object.entries(pool.mix).flatMap(([n, k]) => {
    const missing = k - d.ids.filter((id) => getPuzzle(id).size.cols === Number(n)).length;
    const from = rest.get(Number(n))!;
    return missing > 0 && from.length >= missing ? pick(from, missing, random) : [];
  });
  return extra.length > 0 ? { ...d, ids: [...d.ids, ...extra] } : d;
}
