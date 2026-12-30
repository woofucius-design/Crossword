/**
 * Tries to build a puzzle round every word too long for an ordinary one, and lists those that
 * won't go: puzzle-pipeline/data/typed.txt. A quiz has those typed instead.
 *
 *   PART=0 PARTS=1 node --import tsx scripts/unbuildable.ts
 */
import { satDefinitions, LONGEST_BUILT } from '@/data/puzzles';
import { build } from '@/game/build';
import { orderFor } from '@/game/yours';
import type { CollectedWord } from '@/types/models';

const [part, parts, limit] = [Number(process.env.PART ?? 0), Number(process.env.PARTS ?? 1), Number(process.env.LIMIT ?? 4000)];
const before = new Date(Date.now() - 5 * 86_400_000).toISOString();
const word = (w: string, mastery: CollectedWord['mastery']): CollectedWord => ({
  id: w, userId: 'local', word: w, definition: '', mastery, retention: 100, reviewCount: 1, collectedAt: before, lastReviewAt: before, puzzleId: 'starter-1',
});
const all = satDefinitions().map(([w]) => w);
const long = all.filter((w) => w.length >= 8 && w.length <= LONGEST_BUILT && (!process.env.ONLY || process.env.ONLY.split(',').includes(w)));
const short = all.filter((w) => w.length >= 3 && w.length <= 6);
const took: number[] = [];
for (const w of long.filter((_, i) => i % parts === part)) {
  // Somebody with a couple of dozen others on the go.
  const others = [...short].sort(() => Math.random() - 0.5).slice(0, 24).map((x) => word(x, 'learning'));
  const work = build({ ...orderFor([word(w, 'strong'), ...others], [], Date.now(), w.length === 8 ? 'eight' : { long: w }), need: w.length === 8 ? 3 : 2 });
  const from = performance.now();
  let got = work.next();
  while (!got.done && performance.now() - from < limit) got = work.next();
  took.push(performance.now() - from);
  if (!got.done || !got.value.clue.has(w)) console.log(w, got.done ? 'left out' : 'not built');
}
took.sort((a, b) => a - b);
console.log(`# ${took.length} tried, typically ${Math.round(took[took.length >> 1])} ms`);
