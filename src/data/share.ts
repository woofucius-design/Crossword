import type { RecapWord } from '@/components/crossword/CompletionSheet';
import { fmtClock } from './dates';

/**
 * Where a shared result should send people. Set EXPO_PUBLIC_SHARE_URL once
 * there is a real page or store listing; until then the link is left out,
 * because a made-up address would send every shared result to a stranger.
 */
const SHARE_URL = process.env.EXPO_PUBLIC_SHARE_URL;

/**
 * The shareable result. No answers and no clues, so it can be posted before
 * friends have played, and it says something about the player rather than the
 * puzzle: the squares show which words were new to them.
 */
export function buildShareText(opts: {
  title: string;
  puzzleNumber: number;
  durationSeconds: number;
  hints: number;
  assisted: boolean;
  words: Pick<RecapWord, 'isNew'>[];
  streak: number;
  url?: string;
}): string {
  const { title, puzzleNumber, durationSeconds, hints, assisted, words, streak } = opts;
  const url = opts.url ?? SHARE_URL;
  const fresh = words.filter((w) => w.isNew).length;

  const lines = [
    `LEXICON ${title} #${puzzleNumber}`,
    `⏱ ${fmtClock(durationSeconds)}` +
      (hints > 0 ? ` · ${hints} ${hints === 1 ? 'hint' : 'hints'}` : assisted ? '' : ' · no hints'),
  ];
  if (words.length > 0) {
    lines.push(words.map((w) => (w.isNew ? '🟨' : '🟩')).join(''));
    lines.push(`${words.length} SAT words${fresh > 0 ? `, ${fresh} new to me` : ''}`);
  }
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  if (url) lines.push(url);
  return lines.join('\n');
}
