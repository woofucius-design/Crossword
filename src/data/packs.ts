/**
 * Words mastered to open each bonus pack. Someone who already knows a lot gets
 * the first on day one, which is when they want more; the gaps then widen.
 * Fixed once shipped, and one per pack in corpus.json.
 */
export const PACK_AT = [15, 40, 80, 130, 200, 300];

/** Packs earned by this many mastered words. */
export const packsFor = (mastered: number): number =>
  PACK_AT.filter((n) => mastered >= n).length;
