// Supabase Edge Function: apple-notice. See _shared/apple.ts.
import { appleNotice } from '../_shared/apple.ts';

Deno.serve((req: Request) => appleNotice(req, Deno.env.toObject()));
