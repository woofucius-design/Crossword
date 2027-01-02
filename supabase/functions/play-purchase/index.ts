// Supabase Edge Function: play-purchase. See _shared/play.ts.
import { playPurchase } from '../_shared/play.ts';

Deno.serve((req: Request) => playPurchase(req, Deno.env.toObject()));
