// Teste remoto explícito de contas QA já provisionadas. Não cria contas nem denúncias.
// Modo padrão/login requer fixtures ativas; modo inactive confere o encerramento.
// Não imprime senhas, tokens, URLs assinadas ou dados de denúncias de outras pessoas.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const qa=JSON.parse(fs.readFileSync(new URL('../backend/fluxo-perfis-teste.local',import.meta.url),'utf8'));
const admin=JSON.parse(fs.readFileSync(new URL('../backend/cidadao-teste.local',import.meta.url),'utf8'));
const context={window:{}};
vm.runInNewContext(fs.readFileSync(new URL('../frontend/supabase-config.js',import.meta.url),'utf8'),context);
const config=context.window.FIRE_FORCE_SUPABASE;
const make=()=>createClient(config.url,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url,init={})=>fetch(url,{...init,signal:init.signal??AbortSignal.timeout(30000)})}});
const sessions=[];
async function login(credentials,papel){
  const client=make();sessions.push(client);
  const {data,error}=await client.auth.signInWithPassword({email:credentials.email,password:credentials.password});
  assert.equal(error,null,error?.message);assert.equal(data.user.id,credentials.id);assert.equal(data.user.app_metadata.papel,papel);
  const profile=await client.from('perfis').select('id,papel,ativo').eq('id',credentials.id).single();
  assert.equal(profile.error,null);assert.equal(profile.data.papel,papel);assert.equal(profile.data.ativo,true);
  return {client,token:data.session.access_token};
}
try{
  if(process.argv[2]==='inactive'){
    for(const credentials of [qa.citizen,qa.operator]){
      const client=make();sessions.push(client);
      const signed=await client.auth.signInWithPassword({email:credentials.email,password:credentials.password});assert.equal(signed.error,null);
      const profiles=await client.from('perfis').select('id').eq('id',credentials.id);assert.equal(profiles.error,null);assert.equal(profiles.data.length,0);
      const reports=await client.from('denuncias').select('id');assert.equal(reports.error,null);assert.equal(reports.data.length,0);
      const blocked=await client.rpc('listar_ocorrencias');assert.equal(blocked.error?.code,'42501');
    }
    console.log('PASS REAL: contas QA inativas não leem perfis, denúncias ou triagem, mesmo após autenticar na Auth. Sessões adicionais encerradas.');
  }else{
  const citizen=await login(qa.citizen,'cidadao'),operator=await login(qa.operator,'operador'),administrator=await login(admin,'administrador');
  console.log('PASS REAL: Auth e perfil ativo conferidos para cidadão, bombeiro e administrador.');
  if(process.argv[2]==='login')process.exitCode=0;
  else{
    const mine=await citizen.client.from('denuncias').select('id,protocolo,status,versao,denunciante_id,descricao,historico_status(status_novo,alterado_por),midias_denuncia(caminho_storage,mime_type,tamanho_bytes)').eq('denunciante_id',qa.citizen.id).order('criado_em',{ascending:false});
    assert.equal(mine.error,null);assert.equal(mine.data.length,1,'Esperada somente uma denúncia QA criada pela interface.');
    const report=mine.data[0];assert.match(report.descricao,/^TESTE PASSO 6 — NÃO É OCORRÊNCIA REAL/);assert.equal(report.denunciante_id,qa.citizen.id);
    assert.equal(report.status,'resolvida');assert.equal(report.midias_denuncia.length,1);
    assert.deepEqual(report.historico_status.map(h=>h.status_novo).sort(),['em_analise','encaminhada','recebida','resolvida'].sort());
    assert.equal(report.historico_status.filter(h=>h.alterado_por===qa.operator.id).length,3);
    const denied=await citizen.client.rpc('listar_ocorrencias');assert.equal(denied.error?.code,'42501');
    const deniedStatus=await citizen.client.rpc('atualizar_status_ocorrencia',{p_id:report.id,p_status:'em_analise',p_observacao:'Tentativa bloqueada do cidadão QA.',p_versao:report.versao});
    assert.equal(deniedStatus.error?.code,'42501');
    const other=await citizen.client.from('denuncias').select('id').neq('denunciante_id',qa.citizen.id);assert.equal(other.error,null);assert.equal(other.data.length,0);
    const team=await operator.client.rpc('listar_ocorrencias');assert.equal(team.error,null);
    const operational=team.data.find(r=>r.id===report.id);assert.ok(operational);assert.equal(operational.userEmail,null);assert.equal(operational.detalhes.contato,undefined);
    const exportContext={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../frontend/relatorio-dados.js',import.meta.url),'utf8'),exportContext);
    const exportApi=exportContext.window.AQReportData;
    const operationalRow={...operational.detalhes,protocolo:operational.protocolo,status:'concluida',descricao:operational.descricao,criadaEm:Date.parse(operational.criado_em),userEmail:operational.userEmail};
    const csv=exportApi.csv(exportApi.build([operationalRow],[...exportApi.allowed('bombeiro').map(c=>c.id),'contato','denunciante','descricao'],'bombeiro'));
    assert.doesNotMatch(csv,/CONTATO QA|qa.citizen|Descrição da ocorrência|Contato informado|E-mail do denunciante/);
    assert.match(csv,/Concluída/);assert.match(csv,/Extinto/);assert.equal(csv.split('\r\n').length,2);assert.equal(exportApi.allowed('bombeiro').length,16);
    const direct=await operator.client.from('denuncias').select('id').eq('id',report.id);assert.equal(direct.error,null);assert.equal(direct.data.length,0);
    const users=await operator.client.rpc('listar_usuarios_painel');assert.equal(users.error?.code,'42501');
    const edit=await operator.client.rpc('editar_usuario_painel',{p_id:qa.citizen.id,p_nome:qa.citizen.name,p_papel:'administrador',p_ativo:true});assert.equal(edit.error?.code,'42501');
    const elevate=await operator.client.from('perfis').update({papel:'administrador'}).eq('id',qa.operator.id);assert.equal(elevate.error?.code,'42501');
    const reopen=await operator.client.rpc('atualizar_status_ocorrencia',{p_id:report.id,p_status:'em_analise',p_observacao:'Tentativa de reabertura bloqueada.',p_versao:report.versao});assert.equal(reopen.error?.code,'P0001');
    const stale=await operator.client.rpc('atualizar_status_ocorrencia',{p_id:report.id,p_status:'resolvida',p_observacao:'Tentativa com versão antiga.',p_versao:report.versao-1}).abortSignal(AbortSignal.timeout(15000));assert.equal(stale.status,409);assert.equal(stale.error?.code,'PT409');
    const adminTeam=await administrator.client.rpc('listar_ocorrencias');assert.equal(adminTeam.error,null);
    const full=adminTeam.data.find(r=>r.id===report.id);assert.equal(full.userEmail,qa.citizen.email);assert.equal(full.detalhes.contato,'CONTATO QA FICTÍCIO — NÃO CONTATAR');
    assert.equal((await administrator.client.rpc('listar_usuarios_painel')).error,null);
    const anon=make();sessions.push(anon);const media=report.midias_denuncia[0];assert.equal(media.mime_type,'image/jpeg');
    assert.equal((await citizen.client.storage.from('denuncias').createSignedUrl(media.caminho_storage,60)).error,null);
    const signed=await operator.client.storage.from('denuncias').createSignedUrl(media.caminho_storage,60);assert.equal(signed.error,null);
    const image=await fetch(signed.data.signedUrl);assert.equal(image.status,200);
    const bytes=Buffer.from(await image.arrayBuffer()),original=fs.readFileSync(new URL('../frontend/imagens/queimada1.jpg',import.meta.url));
    assert.equal(bytes.length,media.tamanho_bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),createHash('sha256').update(original).digest('hex'));
    assert.ok((await anon.storage.from('denuncias').createSignedUrl(media.caminho_storage,60)).error);
    assert.notEqual((await fetch(anon.storage.from('denuncias').getPublicUrl(media.caminho_storage).data.publicUrl)).status,200);
    const unrelatedPath='211a7429-df9a-4016-9908-db2d1929e91c/cb0933e8-9153-4470-a6f7-edb3d5702389.jpg';
    assert.ok((await citizen.client.storage.from('denuncias').createSignedUrl(unrelatedPath,60)).error);
    const publicLookup=await fetch(config.url+'/functions/v1/denuncias',{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json',Origin:'http://127.0.0.1:5500'},body:JSON.stringify({protocolo:report.protocolo})});
    assert.equal(publicLookup.status,200);const {denuncia:publicReport}=await publicLookup.json();assert.equal(publicReport.status,'resolvida');assert.equal(publicReport.historico.length,4);
    for(const key of ['descricao','contato','denunciante_id','midias_denuncia','detalhes'])assert.equal(key in publicReport,false);
    for(const entry of publicReport.historico)assert.deepEqual(Object.keys(entry).sort(),['data','status']);
    for(const {client,token} of [citizen,operator,administrator]){
      assert.equal((await client.auth.signOut({scope:'local'})).error,null);
      const old=await fetch(config.url+'/rest/v1/denuncias?id=eq.'+report.id+'&select=id',{headers:{apikey:config.publishableKey,Authorization:'Bearer '+token}});
      const body=await old.json();assert.ok(!old.ok||Array.isArray(body)&&body.length===0,'JWT antigo não pode ler dados após logout.');
      const oldRpc=await fetch(config.url+'/rest/v1/rpc/listar_ocorrencias',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});assert.equal(oldRpc.status,403);
    }
    console.log('PASS REAL: vínculo, três mudanças pelo bombeiro, privacidade por perfil, elevação/reabertura/versão antiga bloqueadas, JPEG íntegro e privado, consulta pública e logout com JWT revogado.');
    console.log('PROTOCOLO QA:',report.protocolo);
  }
  }
}finally{
  for(const client of sessions){await client.auth.signOut({scope:'local'});await client.auth.stopAutoRefresh();}
}
