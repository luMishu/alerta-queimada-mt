// Teste remoto explícito. O modo submit cria UMA denúncia técnica sem anexos.
// Anote o id retornado e remova exclusivamente esse registro técnico após conferir.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const context={window:{}};
vm.runInNewContext(fs.readFileSync(new URL('../frontend/supabase-config.js',import.meta.url),'utf8'),context);
const config=context.window.FIRE_FORCE_SUPABASE;
const endpoint=config.url+'/functions/v1/denuncias';
const call=async(body)=>{const r=await fetch(endpoint,{method:'POST',headers:{apikey:config.publishableKey,Origin:'http://localhost:5500',...(body instanceof FormData?{}:{'Content-Type':'application/json'})},body:body instanceof FormData?body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
const unknown=await call({protocolo:'QMD-2026-'+crypto.randomUUID().replaceAll('-','').toUpperCase()});
assert.equal(unknown.status,200,JSON.stringify(unknown));assert.equal(unknown.body.denuncia,null);
const form=new FormData();form.append('dados',JSON.stringify({privacidade:{aceito:true},descricao:'curta'}));form.append('chave',crypto.randomUUID());
const invalid=await call(form);assert.equal(invalid.status,400,JSON.stringify(invalid));
console.log('PASS remoto: consulta de protocolo inexistente e validação de descrição curta.');
if(process.argv[2]==='submit'){
  const data={descricao:'TESTE TÉCNICO AUTOMATIZADO - NÃO É UMA OCORRÊNCIA REAL.',tipo:'queimada',gravidade:'pequeno',situacao:'extinto',riscoAVidaResposta:'nao',equipeNoLocal:'nao',acesso:'nao-sei',endereco:{municipio:'Cuiabá',nomeVia:'TESTE SEM OCORRÊNCIA',coordenadas:null},privacidade:{aceito:true},vincular:false};
  const key=crypto.randomUUID();
  const make=()=>{const f=new FormData();f.append('dados',JSON.stringify(data));f.append('chave',key);return f;};
  const created=await call(make());assert.equal(created.status,200,JSON.stringify(created));
  console.log('REGISTRO_TECNICO_PARA_LIMPEZA',JSON.stringify(created.body));
  const repeated=await call(make());assert.deepEqual(repeated.body,created.body);
  const found=await call({protocolo:created.body.protocolo});assert.equal(found.status,200,JSON.stringify(found));assert.equal(found.body.denuncia.status,'recebida');assert.equal(found.body.denuncia.municipio,'Cuiabá');assert.equal(found.body.denuncia.historico.length,1);
  for(const k of ['descricao','latitude','longitude','contato','denunciante_id','detalhes'])assert.equal(k in found.body.denuncia,false);
  console.log('PASS remoto: envio anônimo real, reenvio idempotente e consulta pública sem dados privados.');
}
