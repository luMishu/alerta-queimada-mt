import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createTelegramWebhook } from './handler.mjs';
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false, autoRefreshToken: false } });
Deno.serve(createTelegramWebhook({ admin, botToken: Deno.env.get('TELEGRAM_BOT_TOKEN'), webhookSecret: Deno.env.get('TELEGRAM_WEBHOOK_SECRET') }));
