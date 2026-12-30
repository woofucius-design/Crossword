import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Solve } from '@/types/models';
import { erase, reportsAvailable, send } from './config';

/** How one attempt at a puzzle went. Never who made it. */
export interface SolveReport {
  attempt: string;
  /** Only filled in for the private preview. */
  player?: string;
  /** Local date it was last played, for who comes back. */
  day: string;
  puzzle: string;
  /** The filled grid, since a puzzle can be replaced. */
  grid: string;
  difficulty: string;
  expert: boolean;
  solved: boolean;
  /** Solved this one before. */
  replay: boolean;
  seconds: number;
  hints: number;
  assisted: boolean;
  touch: boolean;
  /** "Vocab first" was on at the end. */
  vocabFirst?: boolean;
  /** SAT words, and how each was got. */
  words: Record<string, Solve>;
  /** What the player said when we had a word wrong. */
  said?: { known: string[]; guessed: string[] };
  trace: string;
}

interface Shelf {
  player: string;
  /** Oldest first. */
  reports: { report: SolveReport; sent: boolean; /** Agreed to share. */ ok: boolean }[];
}

const KEY = 'lexicon.reports.v1';
const KEPT = 25;

export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, hex);
}

async function read(): Promise<Shelf> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Shelf;
  } catch {
    // start again
  }
  return { player: newId(), reports: [] };
}
const write = (s: Shelf) => AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});

// One change at a time, so two can't overwrite each other.
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
  const next = turn.then(work, work);
  turn = next.catch(() => {});
  return next;
};

/** Keeps a report on this device, replacing an earlier one of the same attempt.
 *  `ok` is whether the player had agreed to share when they made it. */
export const keepReport = (report: SolveReport, ok: boolean) =>
  inTurn(async () => {
    const s = await read();
    s.reports = [
      ...s.reports.filter((r) => r.report.attempt !== report.attempt),
      { report, sent: false, ok },
    ].slice(-KEPT);
    await write(s);
  });

/** Sends what the player agreed to share and hasn't gone yet. Saying yes covers
 *  the solve on screen (`andLatest`) and later ones, never earlier ones. */
export const sendReports = (andLatest = false) =>
  inTurn(async () => {
    if (!reportsAvailable()) return;
    const s = await read();
    let changed = andLatest && s.reports.length > 0;
    if (changed) s.reports.at(-1)!.ok = true;
    for (const r of s.reports) {
      if (r.sent || !r.ok) continue;
      if (!(await send(s.player, r.report))) break; // offline, most likely
      r.sent = true;
      changed = true;
    }
    if (changed) await write(s);
  });

/** Adds what the player said about their words to the report of that solve. */
export const noteSaid = (puzzle: string, said: NonNullable<SolveReport['said']>) =>
  inTurn(async () => {
    const s = await read();
    const last = s.reports.filter((r) => r.report.puzzle === puzzle && r.report.solved).at(-1);
    if (!last) return;
    last.report = { ...last.report, said };
    last.sent = false;
    await write(s);
  });

export const latestReport = () =>
  inTurn(async () => (await read()).reports.at(-1)?.report);

export const playerId = () =>
  inTurn(async () => {
    const s = await read();
    await write(s);
    return s.player;
  });

/** Deletes everything this player has shared, and starts a new code. */
export const deleteReports = () =>
  inTurn(async () => {
    const s = await read();
    if (reportsAvailable() && !(await erase(s.player))) return false;
    await write({ player: newId(), reports: [] });
    return true;
  });
