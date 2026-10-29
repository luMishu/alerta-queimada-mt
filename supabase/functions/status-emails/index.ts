import {createClient} from 'npm:@supabase/supabase-js@2.118.0';
import {createEmailHandler} from './handler.mjs';
const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default;
const admin=createClient(Deno.env.get('SUPABASE_URL')!,secret,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createEmailHandler({admin,apiKey:Deno.env.get('RESEND_API_KEY'),from:Deno.env.get('STATUS_EMAIL_FROM')||'Alerta Queimada <onboarding@resend.dev>',publicUrl:Deno.env.get('REPORT_PUBLIC_URL')}));
