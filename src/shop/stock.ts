import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BoughtPuzzle } from '@/data/corpus';
import { stockWith } from '@/data/puzzles';
import type { DrawnPack } from '@/types/models';
import { shopAvailable } from './config';

/** A pack that was paid for. The server says what is in it. */
export type OwnedPack = DrawnPack & { name: string };

interface Stock {
  packs: OwnedPack[];
  puzzles: Record<string, BoughtPuzzle>;
}

/**
 * Bought packs, kept on this device so that they open at once and offline. It is only
 * a copy: the server knows what is whose, and it can all be fetched again.
 */
const KEY = 'lexicon.packs.v1';
let stock: Stock = { packs: [], puzzles: {} };

/** Packs whose puzzles are all here. */
const whole = (s: Stock) => s.packs.filter((p) => p.ids.every((id) => s.puzzles[id]));

export async function loadStock(): Promise<OwnedPack[]> {
  if (!shopAvailable) return [];
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as Stock | null;
    if (Array.isArray(saved?.packs) && saved?.puzzles) stock = saved;
  } catch {
    // It will be fetched again.
  }
  if (stock.packs.length > 0) stockWith(stock.puzzles);
  return whole(stock);
}

/** Brings the copy in line with the server's list. `fetch` gets puzzles not here yet. */
export async function restock(
  packs: OwnedPack[],
  fetch: (ids: string[]) => Promise<Record<string, BoughtPuzzle>>,
): Promise<OwnedPack[]> {
  const ids = [...new Set(packs.flatMap((p) => p.ids))];
  const missing = ids.filter((id) => !stock.puzzles[id]);
  const all = { ...stock.puzzles, ...(missing.length > 0 ? await fetch(missing) : {}) };
  // A pack that was refunded leaves, with its puzzles.
  stock = { packs, puzzles: Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]])) };
  stockWith(stock.puzzles);
  // Still theirs for this visit if there is no room to keep it.
  await AsyncStorage.setItem(KEY, JSON.stringify(stock)).catch(() => {});
  return whole(stock);
}

/** For when someone logs out. */
export async function clearStock(): Promise<void> {
  stock = { packs: [], puzzles: {} };
  stockWith({});
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
