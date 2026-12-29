import type { Feedback } from './feedback';
import type { SolveReport } from './store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Set by the private preview page, which has its own place to keep reports. */
interface PreviewPage {
  __saveReport?: (report: SolveReport) => Promise<boolean>;
  __deleteReports?: (player: string) => Promise<boolean>;
  __saveFeedback?: (feedback: Feedback) => Promise<boolean>;
}
const page = (): PreviewPage => (typeof window === 'undefined' ? {} : (window as PreviewPage));

/** Whether there is anywhere for reports to go. Without it nobody is asked. */
export const reportsAvailable = (): boolean => !!page().__saveReport || !!(url && key);

async function call(fn: string, body: object): Promise<boolean> {
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: key!, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Resolves to whether it arrived. A failure is tried again later. */
export async function send(player: string, report: SolveReport): Promise<boolean> {
  const save = page().__saveReport;
  if (save) return save({ ...report, player: codeOf(player) }).catch(() => false);
  if (!url || !key) return false;
  return call('submit_solve_report', { p_player: player, p_attempt: report.attempt, p_data: report });
}

export async function erase(player: string): Promise<boolean> {
  const remove = page().__deleteReports;
  if (remove) return remove(codeOf(player)).catch(() => false);
  if (!url || !key) return false;
  return call('delete_solve_reports', { p_player: player });
}

/** Whether there is anywhere for feedback to go. */
export const feedbackAvailable = (): boolean => !!page().__saveFeedback || !!(url && key);

/** Resolves to whether it arrived. */
export async function sendFeedback(f: Feedback): Promise<boolean> {
  const save = page().__saveFeedback;
  if (save) return save(f).catch(() => false);
  if (!url || !key) return false;
  return call('submit_feedback', { p_id: f.id, p_data: f });
}

/** What a player can read out to say which reports are theirs. The rest of the
 *  id stays secret: it is the key to adding and deleting them. */
export const codeOf = (player: string): string => player.slice(0, 6).toUpperCase();
