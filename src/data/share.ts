import type { RecapWord } from '@/components/crossword/CompletionSheet';
import { helpGiven, LEVEL_NAME, type BestWord } from '@/game/bestWord';
import { fmtClock } from './dates';

/**
 * Where shared results lead: the web version, which plays the same puzzle
 * with nothing to install. The website knows its own address; the phone apps
 * need EXPO_PUBLIC_SHARE_URL. With neither (or "off") the link is left out,
 * since a made-up address would send people to a stranger.
 */
function shareBase(): string | undefined {
  const configured = process.env.EXPO_PUBLIC_SHARE_URL;
  if (configured) return configured === 'off' ? undefined : configured.replace(/\/$/, '');
  const origin = typeof window === 'undefined' ? undefined : window.location?.origin;
  return origin?.startsWith('http') ? origin + (process.env.EXPO_BASE_URL ?? '') : undefined;
}

/** The website itself, where today's puzzle is one tap away. */
export const siteLink = (): string | undefined => shareBase();

/** A link to one puzzle that carries the sender's time as a challenge. */
export function challengeLink(
  puzzleId: string,
  seconds: number,
  expert = false,
  base: string | undefined = shareBase(),
): string | undefined {
  return base && `${base}/puzzle/${puzzleId}?beat=${seconds}${expert ? '&clues=expert' : ''}`;
}

/** The time to beat from a link. Anyone can edit a URL, so only sane ones. */
export function parseChallenge(raw: string | undefined): number | undefined {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n < 86_400 ? n : undefined;
}

export function versus(mine: number, theirs: number): string {
  const gap = fmtClock(Math.abs(mine - theirs));
  if (mine === theirs) return 'A dead heat with your friend!';
  return mine < theirs
    ? `You beat your friend by ${gap}!`
    : `Your friend was ${gap} faster. Race again tomorrow?`;
}

/**
 * The shareable result. No answers and no clues, so it can be posted before
 * friends have played, and it says something about the player rather than the
 * puzzle: the squares show which words were new to them.
 */
export function buildShareText(opts: {
  name: string;
  durationSeconds: number;
  hints: number;
  assisted: boolean;
  expert?: boolean;
  words: Pick<RecapWord, 'isNew'>[];
  streak: number;
  difficulty?: string;
  /** The proudest answer. Only what kind of word it was, never which. */
  best?: Pick<BestWord, 'length' | 'given' | 'level'>;
  link?: string;
}): string {
  const { name, durationSeconds, hints, assisted, words, streak } = opts;
  const fresh = words.filter((w) => w.isNew).length;

  const lines = [
    `LEXICON ${name}${opts.expert ? ' · Expert 🎓' : opts.difficulty ? ` · ${opts.difficulty}` : ''}`,
    `⏱ ${fmtClock(durationSeconds)}` +
      (hints > 0 ? ` · ${hints} ${hints === 1 ? 'hint' : 'hints'}` : assisted ? '' : ' · no hints'),
  ];
  if (opts.best) {
    const { length, given, level } = opts.best;
    lines.push(`🎯 Got a ${LEVEL_NAME[level]} ${length}-letter word ${helpGiven(given)}`);
  }
  if (words.length > 0) {
    lines.push(words.map((w) => (w.isNew ? '🟨' : '🟩')).join(''));
    lines.push(`${words.length} SAT words${fresh > 0 ? `, ${fresh} new to me` : ''}`);
  }
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  if (opts.link) lines.push(`Can you beat me? ${opts.link}`);
  return lines.join('\n');
}
