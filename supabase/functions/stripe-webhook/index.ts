// Supabase Edge Function: stripe-webhook. See _shared/shop.ts.
import { stripeWebhook } from '../_shared/shop.ts';

Deno.serve((req: Request) => stripeWebhook(req, Deno.env.toObject()));
