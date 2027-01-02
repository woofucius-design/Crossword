// Supabase Edge Function: apple-purchase. See _shared/apple.ts.
import { applePurchase } from '../_shared/apple.ts';

Deno.serve((req: Request) => applePurchase(req, Deno.env.toObject()));
