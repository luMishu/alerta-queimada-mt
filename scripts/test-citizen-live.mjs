// Validação real de uma conta técnica já criada e de sua denúncia com anexo.
// Não imprime senha, JWT ou URL assinada. Não modifica a senha nem os dados reais.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const credentials=JSON.parse(fs.readFileSync(new URL('../backend/cidadao-teste.local',import.meta.url),'utf8'));
const context={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../frontend/supabase-config.js',import.meta.url),'utf8'),context);
const config=context.window.FIRE_FORCE_SUPABASE;
const make=()=>createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const client=make(),anon=make();let signedIn=false;
try{
  const {data:login,error:loginError}=await client.auth.signInWithPassword({email:credentials.email,password:credentials.password});
  assert.equal(loginError,null,loginError?.message);signedIn=true;
  const oldToken=login.session.access_token;
  assert.equal(login.user.id,credentials.id);assert.equal(login.user.app_metadata.papel,'cidadao');
  const {data:profile,error:profileError}=await client.from('perfis').select('id,papel,ativo').eq('id',credentials.id).single();
  assert.equal(profileError,null,profileError?.message);assert.equal(profile.papel,'cidadao');assert.equal(profile.ativo,true);
  const {data:reports,error:reportsError}=await client.from('denuncias').select('id,protocolo,denunciante_id,descricao,historico_status(status_novo),midias_denuncia(caminho_storage,mime_type,tamanho_bytes)').order('criado_em',{ascending:false});
  assert.equal(reportsError,null,reportsError?.message);assert.ok(reports.length>0);
  assert.ok(reports.every(r=>r.denunciante_id===credentials.id));
  const report=reports.find(r=>r.descricao.startsWith('TESTE TÉCNICO COM FOTO'));
  assert.ok(report,'A denúncia técnica com foto deve existir.');assert.equal(report.midias_denuncia.length,1);assert.ok(report.historico_status.length>=1);
  const media=report.midias_denuncia[0];assert.equal(media.mime_type,'image/jpeg');
  const {data:signed,error:mediaError}=await client.storage.from('denuncias').createSignedUrl(media.caminho_storage,60);
  assert.equal(mediaError,null,mediaError?.message);
  const image=await fetch(signed.signedUrl);assert.equal(image.status,200);assert.match(image.headers.get('content-type'),/image\/jpeg/);
  const bytes=Buffer.from(await image.arrayBuffer()),original=fs.readFileSync(new URL('../frontend/imagens/queimada1.jpg',import.meta.url));
  assert.equal(bytes.length,media.tamanho_bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),createHash('sha256').update(original).digest('hex'));
  const {error:forbidden}=await anon.storage.from('denuncias').createSignedUrl(media.caminho_storage,60);assert.ok(forbidden,'Visitante não pode gerar link do anexo.');
  const publicUrl=client.storage.from('denuncias').getPublicUrl(media.caminho_storage).data.publicUrl;
  assert.notEqual((await fetch(publicUrl)).status,200,'Bucket privado não pode servir por URL pública.');
  const {error:teamError}=await client.rpc('listar_ocorrencias');assert.equal(teamError?.code,'42501');
  const {data:anonymousRows,error:anonError}=await anon.from('denuncias').select('id').eq('id',report.id);
  assert.ok(anonError||anonymousRows.length===0,'Visitante não pode ler o registro privado.');
  const {error:logoutError}=await client.auth.signOut({scope:'local'});assert.equal(logoutError,null);signedIn=false;
  const {data:{session}}=await client.auth.getSession();assert.equal(session,null);
  const stale=await fetch(config.url+'/rest/v1/denuncias?id=eq.'+report.id+'&select=id',{headers:{apikey:config.publishableKey,Authorization:'Bearer '+oldToken}});
  const staleBody=await stale.json();assert.ok(!stale.ok||Array.isArray(staleBody)&&staleBody.length===0,'Sessão revogada não pode ler a denúncia.');
  console.log('PASS REAL: login cidadão, vínculo, listagem, histórico, JPEG original íntegro, anexo privado, triagem bloqueada e logout com revogação.');
  console.log('PROTOCOLO VALIDADO:',report.protocolo);
}finally{if(signedIn)await client.auth.signOut({scope:'local'});await client.auth.stopAutoRefresh();await anon.auth.stopAutoRefresh();}
