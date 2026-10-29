// Teste remoto opt-in: envia/valida recuperação, sem alterar senhas existentes.
// Use somente um endereço cujo titular tenha autorizado o teste.
import fs from 'node:fs';
import vm from 'node:vm';
import * as sdk from '@supabase/supabase-js';
const values = new Map();
globalThis.localStorage = { getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k) };
globalThis.CustomEvent = class {};
globalThis.location = { pathname: '/login.html' };
globalThis.window = { AQ:{}, dispatchEvent(){}, supabase:{createClient:(url,key,options)=>sdk.createClient(url,key,{...options,auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})} };
for(const file of ['supabase-config.js','auth-client.js']) vm.runInThisContext(fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8'));
const auth=window.AQ.auth, email=process.env.FIRE_FORCE_TEST_EMAIL;
if(!email)throw Error('Informe FIRE_FORCE_TEST_EMAIL autorizado.');
if(process.argv[2]==='request'){
  await auth.requestRecovery(email);
  console.log('PASS: solicitação de recuperação aceita pelo Supabase (entrega ainda depende do provedor).');
}else if(process.argv[2]==='verify'){
  const token=process.env.FIRE_FORCE_TEST_CODE;
  if(!/^\d{6}$/.test(token||''))throw Error('Informe FIRE_FORCE_TEST_CODE.');
  await auth.verifyRecovery(email,token);
  const profile=await auth.refresh();
  if(!profile?.emailValidado)throw Error('Perfil não confirmado.');
  const {error}=await auth.client.auth.signOut({scope:'local'});if(error)throw error;
  if(await auth.refresh()!==null)throw Error('Sessão não foi encerrada.');
  console.log('PASS: código real validado, perfil carregado e sessão de teste encerrada; senha preservada.');
}else throw Error('Use request ou verify. Nenhum modo altera senhas.');
await auth.client.auth.stopAutoRefresh();
