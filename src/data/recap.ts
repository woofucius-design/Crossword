import type { CollectedWord, PuzzleCompletion } from '@/types/models';
import { addDays } from './corpus';
import { localISODate } from './dates';
import { byRarity, tally } from './rarity';

/** Weeks run Monday to Sunday, so the Sunday Challenge closes each one. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // Sunday is 0
  return addDays(day, -((weekday + 6) % 7));
}

export interface Recap {
  start: string;
  end: string;
  days: { day: string; solved: boolean }[];
  daysPlayed: number;
  puzzles: number;
  /** Collected this week, the hardest first. */
  words: CollectedWord[];
  reviews: number;
  /** Words collected the week before. */
  wordsBefore: number;
}

const knows = (w: CollectedWord) => w.mastery === 'mastered' || w.mastery === 'strong';

export function recapOf(
  start: string,
  completions: PuzzleCompletion[],
  words: CollectedWord[],
  reviewLog: Record<string, number>,
): Recap {
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const collectedIn = (from: string, to: string) =>
    words.filter((w) => {
      const day = localISODate(new Date(w.collectedAt));
      return day >= from && day <= to;
    });
  const played = new Set(completions.flatMap((c) => c.days ?? []));
  return {
    start,
    end: week[6],
    days: week.map((day) => ({ day, solved: played.has(day) })),
    daysPlayed: week.filter((d) => played.has(d)).length,
    // A solve that crossed midnight belongs to the day it was finished.
    puzzles: completions.filter((c) => week.includes(c.days?.at(-1) ?? '')).length,
    // Among equals, a word they know comes before one they only met, and long words
    // are the ones people are proud of.
    words: byRarity(
      collectedIn(start, week[6]).sort(
        (a, b) => Number(knows(b)) - Number(knows(a)) || b.word.length - a.word.length,
      ),
    ).flatMap((g) => g.words),
    reviews: week.reduce((n, d) => n + (reviewLog[d] ?? 0), 0),
    wordsBefore: collectedIn(addDays(start, -7), addDays(start, -1)).length,
  };
}

/** "Dec 21 – 27", "Dec 28 – Jan 3" */
export function weekLabel(start: string, end: string): string {
  const show = (iso: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', opts);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${show(start, { month: 'short', day: 'numeric' })} – ${show(
    end,
    sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' },
  )}`;
}

export const countOf = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "You played 3 days, solved 5 puzzles and collected 21 new words." */
export function weekInWords(r: Recap): string {
  if (r.puzzles === 0) return 'Nothing solved yet. Your days, puzzles and new words will add up here.';
  const words = r.words.length > 0 ? ` and collected ${countOf(r.words.length, 'new word')}` : '';
  const days = `You played ${countOf(r.daysPlayed, 'day')}`;
  return `${days}${words ? ',' : ' and'} solved ${countOf(r.puzzles, 'puzzle')}${words}.`;
}

/** For friends: the numbers, and no answers for anyone still playing. */
export function recapForFriends(r: Recap, streak: number, link?: string): string {
  const lines = [
    `My Dexword week, ${weekLabel(r.start, r.end)}`,
    r.days.map((d) => (d.solved ? '🟧' : '⬜')).join(''),
    `${countOf(r.puzzles, 'puzzle')} solved · ${countOf(r.words.length, 'word')} collected`,
  ];
  const best = tally(r.words, ['Arcane', 'Rare'], ' · ');
  if (best) lines.push(`✦ ${best}`);
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  if (link) lines.push(`Play today's: ${link}`);
  return lines.join('\n');
}

/** For a parent: what was learned, the hardest of it first, and a way to talk about it. */
export function recapForParent(r: Recap, link?: string): string {
  const shown = r.words.slice(0, 6);
  const mastered = r.words.filter((w) => w.mastery === 'mastered').length;
  const all = shown.length === r.words.length;
  const lines = [
    `This week (${weekLabel(r.start, r.end)}) I solved ${countOf(r.puzzles, 'crossword')} ` +
      `and collected ${countOf(r.words.length, 'vocab word')}` +
      (mastered === 0 ? '.' : mastered === r.words.length ? ', all mastered.' : `, ${mastered} already mastered.`),
    ...(all ? [] : [`By difficulty: ${tally(r.words)}.`, '', 'The hardest ones:']),
    // They may not play, so a name for a kind of word has to say what it means.
    ...byRarity(shown).flatMap((g) => [
      ...(g.rarity === 'Arcane' ? ['Arcane (above and beyond the SAT)'] : g.rarity ? [g.rarity] : []),
      ...g.words.map((w) => `• ${w.word}: ${w.definition}`),
    ]),
    '',
    'Ask me to use one in a sentence!',
  ];
  if (link) lines.push(`Try today's puzzle: ${link}`);
  return lines.join('\n');
}

/** Every finished week with something in it, newest first. */
export function pastWeeks(
  completions: PuzzleCompletion[],
  words: CollectedWord[],
  reviewLog: Record<string, number>,
  today: string = localISODate(),
): Recap[] {
  const days = [...completions.flatMap((c) => c.days ?? []), ...words.map((w) => localISODate(new Date(w.collectedAt)))];
  if (days.length === 0) return [];
  const first = weekStart(days.sort()[0]);
  const out: Recap[] = [];
  for (let start = addDays(weekStart(today), -7); start >= first; start = addDays(start, -7)) {
    const r = recapOf(start, completions, words, reviewLog);
    if (r.puzzles > 0 || r.words.length > 0) out.push(r);
  }
  return out;
}
