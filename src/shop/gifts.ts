import { useMemo } from 'react';
import { useAccount } from '@/account/AccountProvider';
import { LEVELS } from '@/data/levels';
import { pools } from '@/data/puzzles';
import { useApp } from '@/stores/AppStore';
import type { Puzzle } from '@/types/models';
import { useShop } from './ShopProvider';

/** A kind of pack to be had for nothing. They get one, so taking one is choosing it. */
export interface Gift {
  key: string;
  level: Puzzle['difficulty'];
  mix: Record<string, number>;
  taken: boolean;
}

/**
 * The free pack for people who test the app, of whichever level they choose. On the website
 * the server deals it, once to an account. In a build that carries its own puzzles to try out,
 * it is drawn here.
 */
export function useGifts(): {
  gifts: Gift[];
  /** They have chosen. */
  chosen?: Gift;
  /** They have to log in first. */
  locked: boolean;
  /** Resolves to what went wrong, if something did. */
  take: (key: string) => Promise<string | undefined>;
} {
  const { shelves, claim } = useShop();
  const { status } = useAccount();
  const { drawn, getPack } = useApp();
  const here = pools();
  const gifts = useMemo(() => {
    const all: Gift[] = here.length > 0
      ? here.filter((p) => p.gift).map((p) => ({
          key: p.key, level: p.name as Gift['level'], mix: p.mix, taken: drawn.some((d) => d.pool === p.key),
        }))
      : shelves.filter((s) => s.gift && (s.gift === 'taken' || s.left > 0)).map((s) => ({
          key: s.key, level: s.name as Gift['level'], mix: s.mix, taken: s.gift === 'taken',
        }));
    return all.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  }, [here, shelves, drawn]);
  return {
    gifts,
    chosen: gifts.find((g) => g.taken),
    locked: here.length === 0 && status !== 'in',
    take: here.length > 0
      ? async (key) => (getPack(key) ? undefined : "We couldn't fill this pack. Please tell us.")
      : claim,
  };
}
