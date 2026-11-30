import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { criarLoginProtegido } from './handler.mjs';

const url = Deno.env.get('SUPABASE_URL')!;
const segredo = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
const chavePublica = Deno.env.get('SUPABASE_ANON_KEY') || JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default;
const origens = (Deno.env.get('REPORT_ALLOWED_ORIGINS') ||
  'https://fire-force-do4.pages.dev,http://localhost:5500,http://127.0.0.1:5500').split(',').map(s=>s.trim());
const admin = createClient(url,segredo,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(criarLoginProtegido({admin,url,segredo,chavePublica,origens}));
