import { useSyncExternalStore } from 'react';
import { builtId } from '@/data/built';
import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import { build, type Filled, type Role } from './build';
import { orderFor, plansFor } from './yours';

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
const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** Starts one unless there is one already from these same words. */
export function prepare(words: CollectedWord[], completions: PuzzleCompletion[]): void {
  const from = [...orderFor(words, completions).targets, completions.length].sort().join();
  if (from === madeFrom && job.state !== 'idle' && job.state !== 'failed') return;
  madeFrom = from;
  const mine = ++run;
  set({ state: 'building' });
  const plans = plansFor(words, completions);
  let order: ReturnType<typeof orderFor>;
  let work: ReturnType<typeof build>;
  let tries: [need: number, patience: number][] = [];
  let spent = 0;
  /** Fewer of their words, or else another kind of puzzle. False when there is nothing left. */
  const another = (): boolean => {
    while (tries.length === 0) {
      const plan = plans.shift();
      if (!plan) return false;
      order = orderFor(words, completions, Date.now(), plan.shape);
      tries = plan.tries.filter(([need]) => need <= order.targets.length);
    }
    work = build({ ...order, need: tries[0][0] });
    spent = 0;
    return true;
  };
  const finish = ({ grid, clue }: Filled) => {
    const roles = new Map<string, Role>(order.entries.map((e) => [e.word, e.role]));
    const id = builtId({ grid, clue }, roles, Date.now());
    set({ state: 'ready', id, words: order.targets.filter((w) => clue.has(w)) });
  };
  const step = () => {
    if (mine !== run) return;
    if (!work && !another()) return set({ state: 'failed' });
    const since = now();
    while (now() - since < SLICE) {
      const got = work.next();
      if (!got.done) continue;
      if (got.value) return finish(got.value);
      // Not with these patterns, however few of their words it held.
      tries = [];
      if (!another()) return set({ state: 'failed' });
      break;
    }
    spent += now() - since;
    if (spent > tries[0][1]) {
      tries.shift();
      if (!another()) return set({ state: 'failed' });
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

export const currentJob = (): Job => job;

export const useBuilder = (): Job =>
  useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => job, () => job);
