/**
 * Tries to build a puzzle round every word too long for an ordinary one, as the app would, and
 * lists any that no kind of puzzle takes. There should be none: nothing else masters a word.
 * One with a Q took more everyday words with a Q in the bank, FAQ and QUO above all.
 *
 *   PART=0 PARTS=1 npx tsx --tsconfig tsconfig.json scripts/unbuildable.ts
 */
import { LONGEST_BUILT } from '@/data/built';
import { satDefinitions } from '@/data/puzzles';
import { build } from '@/game/build';
import { orderFor, plansFor } from '@/game/yours';
import type { CollectedWord } from '@/types/models';

const [part, parts] = [Number(process.env.PART ?? 0), Number(process.env.PARTS ?? 1)];
const before = new Date(Date.now() - 5 * 86_400_000).toISOString();
const word = (w: string, mastery: CollectedWord['mastery']): CollectedWord => ({
  id: w, userId: 'local', word: w, definition: '', mastery, retention: 100, reviewCount: 1, collectedAt: before, lastReviewAt: before, puzzleId: 'starter-1',
});
const all = satDefinitions().map(([w]) => w);
const long = all.filter((w) => w.length >= 8 && (!process.env.ONLY || process.env.ONLY.split(',').includes(w)));
const short = all.filter((w) => w.length >= 3 && w.length <= 7);
const took: number[] = [];
const kinds: Record<string, number> = {};
for (const w of long.filter((_, i) => i % parts === part)) {
  if (w.length > LONGEST_BUILT) console.log(w, 'is too long');
  // Somebody with only a few others on the go.
  const words = [word(w, 'strong'), ...[...short].sort(() => Math.random() - 0.5).slice(0, 10).map((x) => word(x, 'learning'))];
  const from = performance.now();
  let found: string | undefined;
  for (const { shape, tries } of plansFor(words, []).filter((p) => p.shape !== 'square')) {
    for (const [need, patience] of tries) {
      const work = build({ ...orderFor(words, [], Date.now(), shape), need });
      const since = performance.now();
      let got = work.next();
      while (!got.done && performance.now() - since < patience) got = work.next();
      if (got.done && got.value?.clue.has(w)) found = typeof shape === 'object' ? 'wide' : shape;
      if (got.done) break;
    }
    if (found) break;
  }
  took.push(performance.now() - from);
  if (!found) console.log(w, 'not built');
  else {
    kinds[found] = (kinds[found] ?? 0) + 1;
  }
}
took.sort((a, b) => a - b);
console.log(`# ${took.length} tried, typically ${Math.round(took[took.length >> 1])} ms, one in ten over ${Math.round(took[Math.floor(took.length * 0.9)])}`, JSON.stringify(kinds));
