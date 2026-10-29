// Teste remoto opt-in. Cria somente a denúncia identificada pela fixture local
// de e-mail e muda seu status uma vez. Pode enviar um aviso ao inbox autorizado.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';

assert.equal(process.argv[2], 'run', 'Use run para autorizar o teste remoto.');
const context={window:{}};
vm.runInNewContext(fs.readFileSync(new URL('../frontend/supabase-config.js',import.meta.url),'utf8'),context);
const config=context.window.FIRE_FORCE_SUPABASE;
const fixturePath=new URL('../backend/email-dominio-teste.local',import.meta.url);
const fixture=JSON.parse(fs.readFileSync(fixturePath,'utf8'));
assert.ok(fixture.verifiedAt,'Confirme o cadastro antes de testar o aviso.');
const save=()=>fs.writeFileSync(fixturePath,JSON.stringify(fixture,null,2)+'\n');
const sessions=[];
function make(){
  const client=createClient(config.url,config.publishableKey,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:(url,init={})=>fetch(url,{...init,signal:init.signal??AbortSignal.timeout(30000)})}
  });
  sessions.push(client);return client;
}
try{
  const citizen=make();
  const signed=await citizen.auth.signInWithPassword({email:fixture.email,password:fixture.password});
  assert.equal(signed.error,null);
  assert.equal(signed.data.user.id,fixture.id);
  assert.equal(signed.data.user.app_metadata.papel??'cidadao','cidadao');
  const profile=await citizen.from('perfis').select('papel,ativo,notif_email').eq('id',fixture.id).single();
  assert.equal(profile.error,null);assert.equal(profile.data.papel,'cidadao');
  assert.equal(profile.data.ativo,true);assert.equal(profile.data.notif_email,true);
  fixture.reportKey??=randomUUID();save();
  const payload={
    descricao:'TESTE DE EMAIL — NÃO É OCORRÊNCIA REAL. Validação do aviso de status para o segundo destinatário após verificar o domínio.',
    tipo:'queimada',gravidade:'pequeno',situacao:'extinto',riscoAVidaResposta:'nao',equipeNoLocal:'nao',acesso:'nao-sei',
    endereco:{municipio:'Cuiabá',nomeVia:'TESTE SEM OCORRÊNCIA',coordenadas:null},privacidade:{aceito:true},vincular:true
  };
  const body=new FormData();body.append('dados',JSON.stringify(payload));body.append('chave',fixture.reportKey);
  const response=await fetch(config.url+'/functions/v1/denuncias',{
    method:'POST',headers:{apikey:config.publishableKey,Origin:'http://localhost:5500',Authorization:'Bearer '+signed.data.session.access_token},
    body,signal:AbortSignal.timeout(30000)
  });
  const result=await response.json();assert.equal(response.status,200,result.error);
  assert.ok(result.id);assert.match(result.protocolo,/^QMD-\d{4}-[A-F0-9]{32}$/);
  fixture.reportId=result.id;fixture.protocol=result.protocolo;save();
  const own=await citizen.from('denuncias').select('id,denunciante_id,status,versao,descricao').eq('id',fixture.reportId).single();
  assert.equal(own.error,null);assert.equal(own.data.denunciante_id,fixture.id);assert.match(own.data.descricao,/^TESTE DE EMAIL/);
  const adminCredentials=JSON.parse(fs.readFileSync(new URL('../backend/cidadao-teste.local',import.meta.url),'utf8'));
  const admin=make();
  const login=await admin.auth.signInWithPassword({email:adminCredentials.email,password:adminCredentials.password});
  assert.equal(login.error,null);assert.equal(login.data.user.app_metadata.papel,'administrador');
  if(own.data.status==='recebida'){
    const changed=await admin.rpc('atualizar_status_ocorrencia',{
      p_id:fixture.reportId,p_status:'em_analise',
      p_observacao:'TESTE TÉCNICO DE EMAIL — NÃO É OCORRÊNCIA REAL. Conferir somente entrega do aviso ao destinatário autorizado.',p_versao:own.data.versao
    }).abortSignal(AbortSignal.timeout(30000));
    assert.equal(changed.error,null,changed.error?.message);
  }
  const updated=await citizen.from('denuncias').select('status,historico_status(status_novo)').eq('id',fixture.reportId).single();
  assert.equal(updated.error,null);assert.equal(updated.data.status,'em_analise');assert.equal(updated.data.historico_status.length,2);
  fixture.statusTestAt=new Date().toISOString();save();
  console.log('PASS REAL: cidadão ativo, denúncia vinculada, mudança pelo administrador e histórico do titular conferidos. Protocolo:',fixture.protocol);
}finally{
  for(const client of sessions){await client.auth.signOut({scope:'local'});await client.auth.stopAutoRefresh();}
}
