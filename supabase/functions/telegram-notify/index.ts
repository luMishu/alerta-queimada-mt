import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createTelegramHandler } from './handler.mjs';
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false, autoRefreshToken: false } });
Deno.serve(createTelegramHandler({ admin, botToken: Deno.env.get('TELEGRAM_BOT_TOKEN'), publicUrl: Deno.env.get('REPORT_PUBLIC_URL') }));
