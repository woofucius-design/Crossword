import type { SupabaseClient } from '@supabase/supabase-js';
import { canonical, mergeProgress, parseProgress, type Progress } from './progress';

/**
 * Merges this device with the account and writes the result back.
 *
 * Another device can write between our read and our write, so each write names
 * the version it read. If that has moved on, nothing is written and we merge
 * again with what is there now.
 */
export async function syncProgress(
  client: SupabaseClient,
  userId: string,
  local: Progress,
): Promise<Progress> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: row, error } = await client
      .from('progress')
      .select('data, version')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;

    if (!row) {
      const { error: failed } = await client
        .from('progress')
        .insert({ user_id: userId, data: local, version: 1 });
      if (!failed) return local;
      if (failed.code === '23505') continue; // another device got there first
      throw failed;
    }

    const remote = parseProgress(row.data, local);
    const merged = mergeProgress(local, remote);
    if (canonical(merged) === canonical(row.data)) return merged;

    const { data: written, error: failed } = await client
      .from('progress')
      .update({ data: merged, version: row.version + 1 })
      .eq('user_id', userId)
      .eq('version', row.version)
      .select('version');
    if (failed) throw failed;
    if (written.length === 1) return merged;
  }
  throw new Error('progress kept changing');
}
