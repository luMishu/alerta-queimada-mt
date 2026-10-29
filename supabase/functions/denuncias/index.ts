import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createHandler } from './handler.mjs';
const url=Deno.env.get('SUPABASE_URL')!;
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default;
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const origins=(Deno.env.get('REPORT_ALLOWED_ORIGINS')||'http://localhost:5500,http://127.0.0.1:5500').split(',').map(s=>s.trim());
Deno.serve(createHandler({admin,url,secret,origins}));
