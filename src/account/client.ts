import type { SupabaseClient } from '@supabase/supabase-js';

/** The phone apps have no accounts yet; see client.web.ts. */
export async function loadClient(): Promise<SupabaseClient | null> {
  return null;
}

export async function endSession(): Promise<void> {}
