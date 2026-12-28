// Supabase Edge Function: buy-pack. See _shared/shop.ts.
import { buyPack } from '../_shared/shop.ts';

Deno.serve((req: Request) => buyPack(req, Deno.env.toObject()));
