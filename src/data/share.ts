import { TEASER_SAYS, type Teaser } from '@/game/teasers';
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
  /** The clue to open on, when the message asks one. */
  at?: string,
  base: string | undefined = shareBase(),
): string | undefined {
  return (
    base &&
    `${base}/puzzle/${puzzleId}?beat=${seconds}${expert ? '&clues=expert' : ''}${at ? `&at=${at}` : ''}`
  );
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
 * The shareable result. It asks the friend a clue or two rather than saying how
 * well it went: they will try to answer before they notice. Never an answer, so
 * it can be posted before anyone else has played.
 */
export function buildShareText(opts: {
  name: string;
  durationSeconds: number;
  hints: number;
  assisted: boolean;
  expert?: boolean;
  streak: number;
  difficulty?: string;
  teasers: Teaser[];
  link?: string;
}): string {
  const { name, durationSeconds, hints, assisted, streak, teasers } = opts;
  // "Expert 5" and "Medium 9×9 #5" say it already.
  const says =
    opts.difficulty && name.startsWith(opts.difficulty)
      ? opts.expert ? ' 🎓' : ''
      : opts.expert ? ' · Expert 🎓' : opts.difficulty ? ` · ${opts.difficulty}` : '';
  const lines = [
    `LEXICON ${name}${says}`,
    `⏱ ${fmtClock(durationSeconds)}` +
      (hints > 0 ? ` · ${hints} ${hints === 1 ? 'hint' : 'hints'}` : assisted ? '' : ' · no hints') +
      (streak > 1 ? ` · 🔥 ${streak}-day streak` : ''),
  ];
  for (const t of teasers) lines.push('', TEASER_SAYS[t.kind], `“${t.clue}” (${t.size})`);
  if (opts.link) {
    const ask = teasers.length > 1 ? 'Got them? Type them in:' : teasers.length ? 'Got it? Type it in:' : 'Can you beat me?';
    lines.push('', `${ask} ${opts.link}`);
  }
  return lines.join('\n');
}
