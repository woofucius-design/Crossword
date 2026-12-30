import { useSyncExternalStore } from 'react';
import { builtId } from '@/data/built';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import { build, type Filled, type Role } from './build';
import { LEAST, MOST, orderFor } from './yours';

/**
 * Builds a player's puzzle a little at a time, so that one is ready by the time they ask.
 * There is only ever one on the go, and it is kept until it is played or out of date.
 */
export type Job =
  | { state: 'idle' }
  | { state: 'building' }
  | { state: 'ready'; id: string; words: string[] }
  | { state: 'failed' };

let job: Job = { state: 'idle' };
let madeFrom = '';
let run = 0;
const listeners = new Set<() => void>();
const set = (next: Job) => {
  job = next;
  listeners.forEach((f) => f());
};

/** At a time, in milliseconds: short enough that a tap is still answered at once. */
const SLICE = 10;
/** Working time to give each number of words, before settling for one fewer. */
const PATIENCE: Record<number, number> = { [MOST]: 900, 5: 3500, [LEAST]: 12000 };

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** Starts one unless there is one already from these same words. */
export function prepare(words: CollectedWord[], completions: PuzzleCompletion[]): void {
  const order = orderFor(words, completions);
  const from = [...order.targets].sort().join();
  if (from === madeFrom && job.state !== 'idle' && job.state !== 'failed') return;
  madeFrom = from;
  const mine = ++run;
  set({ state: 'building' });
  const roles = new Map<string, Role>(order.entries.map((e) => [e.word, e.role]));
  let need = Math.min(MOST, order.targets.length);
  let work = build({ ...order, need });
  let spent = 0;
  const finish = ({ grid, clue }: Filled) => {
    const id = builtId({ grid, clue }, roles, Date.now());
    set({ state: 'ready', id, words: order.targets.filter((w) => clue.has(w)) });
  };
  const step = () => {
    if (mine !== run) return;
    const from_ = now();
    while (now() - from_ < SLICE) {
      const got = work.next();
      if (got.done) return finish(got.value);
    }
    spent += now() - from_;
    if (spent > (PATIENCE[need] ?? 1500)) {
      if (need <= LEAST) return set({ state: 'failed' });
      need -= 1;
      spent = 0;
      work = build({ ...order, need });
    }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

/** It has been opened, so the next one has to be another. */
export function taken(): void {
  run += 1;
  madeFrom = '';
  set({ state: 'idle' });
}

export const useBuilder = (): Job =>
  useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => job, () => job);
