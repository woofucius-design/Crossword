/**
 * When to suggest an account. Without one, everything a player has is in one browser,
 * and browsers clear things out: Safari does after about a week away. So it is worth
 * asking early, as soon as there is something to lose, and again when there is more.
 * Three times in all, never twice in a day, and never in the way of playing.
 */
export function askToSave(
  at: { declined: number; declinedOn?: string; solves: number; words: number; streak: number },
  today: string,
): boolean {
  if (at.declinedOn === today) return false;
  switch (at.declined) {
    case 0:
      return at.solves >= 1;
    case 1:
      return at.words >= 40 || at.streak >= 3;
    case 2:
      return at.words >= 120 || at.streak >= 7;
    default:
      return false;
  }
}
