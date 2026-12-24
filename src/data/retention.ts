import type { CollectedWord, MasteryTier } from '@/types/models';
import { colors } from '@/theme/tokens';

const DAY = 86_400_000;

/**
 * Days for recall to halve. Each successful, spaced review moves a word up a
 * tier and so roughly doubles how long it can be left alone. A word is due
 * at 70%, about half a half-life in: under a day for a new word, a month
 * for a mastered one.
 */
const HALF_LIFE: Record<MasteryTier, number> = {
  new: 1.7,
  learning: 4,
  familiar: 10,
  strong: 24,
  mastered: 60,
};

export const DUE_BELOW = 70;

/** Whole days since a timestamp. */
export function daysSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / DAY));
}

/**
 * Estimated recall right now. The stored `retention` is the value at the last
 * review; time does the rest.
 */
export function retentionNow(w: CollectedWord, now: number = Date.now()): number {
  const days = Math.max(0, (now - Date.parse(w.lastReviewAt ?? w.collectedAt)) / DAY);
  return Math.round(w.retention * 0.5 ** (days / HALF_LIFE[w.mastery]));
}

const TIERS: MasteryTier[] = ['new', 'learning', 'familiar', 'strong', 'mastered'];

/**
 * The outcome of one review. A tier is only earned when half a day has passed
 * since the last one, otherwise tapping "Got it" five times in a minute would
 * call a word mastered.
 */
export function applyReview(
  w: CollectedWord,
  gotIt: boolean,
  now: number = Date.now(),
): CollectedWord {
  const tier = TIERS.indexOf(w.mastery);
  const spaced =
    w.lastReviewAt === null || now - Date.parse(w.lastReviewAt) >= DAY / 2;
  const next = gotIt
    ? Math.min(tier + (spaced ? 1 : 0), TIERS.length - 1)
    : Math.min(tier, Math.max(tier - 1, 1));
  return {
    ...w,
    mastery: TIERS[next],
    // A miss stays below the due line so the word comes straight back.
    retention: gotIt ? 100 : DUE_BELOW - 10,
    reviewCount: w.reviewCount + 1,
    lastReviewAt: new Date(now).toISOString(),
  };
}

/** Below the comfortable threshold. Expects live retention, as the store serves it. */
export function isDue(w: CollectedWord): boolean {
  return w.retention < DUE_BELOW;
}

/** Higher means more urgent. */
export function urgencyScore(w: CollectedWord): number {
  return 100 - w.retention;
}

export interface FocusReason {
  label: string;
  color: string;
}

export function focusReason(w: CollectedWord): FocusReason {
  if (w.reviewCount === 0) return { label: 'Not reviewed yet', color: colors.masteryNew };
  if (w.retention < 45) return { label: 'About to forget', color: colors.red };
  if (w.retention < DUE_BELOW) return { label: 'Slipping', color: colors.masteryLearning };
  return { label: 'Holding steady', color: colors.mint };
}
