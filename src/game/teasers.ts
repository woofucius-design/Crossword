import type { Evidence, PuzzleWord } from '@/types/models';
import { howSolved } from './evidence';

/**
 * A clue to pass on with a result. Someone reading it can't help trying to
 * answer it, which is the oldest way a crossword gets shared: "ten letters, a
 * monkey's grasping tail?" The answer is never given.
 */
export interface Teaser {
  /** Which clue it is, so a link can open on it. */
  id: string;
  clue: string;
  /** "10", or "8, 2 words". */
  size: string;
  kind: 'cold' | 'back' | 'stuck' | 'try';
}

export const TEASER_SAYS: Record<Teaser['kind'], string> = {
  cold: '🎯 Got this one straight from the clue:',
  back: '💡 Learned this one here, and today I knew it:',
  stuck: '🤔 This one had me stuck for a while:',
  try: '✏️ Can you get this one?',
};

const MOST = 2;

/** Clues that mean little on their own, or give the game away as filler. */
const dull = (clue: string) => /abbr\.|: var\.|^___/i.test(clue);

/** The clue that took the most coming back to, if any really did. */
function sticking(words: PuzzleWord[], e: Evidence): PuzzleWord | undefined {
  return words
    .filter((w) => w.length > 2 && howSolved(w, e) === 'struggled' && (e.looks[w.id] ?? 0) >= 3)
    .sort((a, b) => (e.looks[b.id] ?? 0) - (e.looks[a.id] ?? 0) || b.length - a.length)[0];
}

/**
 * One or two clues for this result, proudest first. There is always one: with
 * nothing to boast about or complain of, the hardest SAT word asks for itself.
 */
export function teasers(
  words: PuzzleWord[],
  e: Evidence,
  expert: boolean,
  picks: { cold?: string; back?: string },
): Teaser[] {
  const shown = (w: PuzzleWord) => (expert && w.expertClue) || w.clue;
  const good = words.filter((w) => !dull(shown(w)));
  const chosen: [Teaser['kind'], PuzzleWord | undefined][] = [
    ['cold', good.find((w) => w.id === picks.cold)],
    ['back', good.find((w) => w.vocab !== undefined && w.vocab === picks.back)],
    ['stuck', sticking(good, e)],
  ];
  const out: Teaser[] = [];
  const add = (kind: Teaser['kind'], w?: PuzzleWord) => {
    if (!w || out.length === MOST || out.some((t) => t.id === w.id || t.clue === shown(w))) return;
    const parts = w.phrase?.split(' ').length ?? 1;
    out.push({
      id: w.id,
      clue: shown(w),
      size: parts > 1 && !expert ? `${w.length}, ${parts} words` : `${w.length}`,
      kind,
    });
  };
  chosen.forEach(([kind, w]) => add(kind, w));
  if (out.length === 0) {
    const sat = good.filter((w) => w.isSATVocab);
    add('try', [...sat].sort((a, b) => b.level - a.level || b.length - a.length)[0]);
  }
  return out;
}
