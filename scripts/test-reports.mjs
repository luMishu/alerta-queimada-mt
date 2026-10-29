import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {createHandler} from '../supabase/functions/denuncias/handler.mjs';
import {validateReport,validateFiles} from '../supabase/functions/denuncias/validation.mjs';
const payload={descricao:'TESTE TÉCNICO de uma ocorrência fictícia.',tipo:'queimada',gravidade:'medio',situacao:'ativo',riscoAVidaResposta:'nao',equipeNoLocal:'nao-sei',acesso:'facil',endereco:{municipio:'Cuiabá',nomeVia:'Rua Teste',coordenadas:null},privacidade:{aceito:true},status:'resolvida',denunciante_id:'forjado'};
assert.equal(validateReport(payload).status,undefined);assert.equal(validateReport(payload).denunciante_id,undefined);
assert.throws(()=>validateReport({...payload,descricao:'curta'}),/20 a 300/);
assert.throws(()=>validateReport({...payload,endereco:{municipio:'Cuiabá',coordenadas:{latitude:1,longitude:1}}}),/Mato Grosso/);
await assert.rejects(validateFiles([new File(['script'], 'foto.png',{type:'image/png'})]),/Arquivo inválido/);
const image=new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'teste.png',{type:'image/png'});
await validateFiles([image]);
const protocol='QMD-2026-'+'A'.repeat(32);
let allow=true,existing=null,writeError=false,stored=null,uploads=0,removed=0,validSession=false;
const admin={
  rpc:async(name,args)=>{
    if(name==='consumir_limite_denuncias')return{data:allow};
    if(name==='verificar_sessao_denuncia')return{data:validSession};
    if(name==='consultar_denuncia_publica')return{data:{protocolo:protocol,status:'recebida',municipio:'Cuiabá'}};
    if(name==='registrar_denuncia'){if(writeError)return{error:{message:'db error'}};stored=args;return{data:{id:args.p_id,protocolo:protocol}};}
    throw Error(name);
  },
  from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:existing})})})}),
  auth:{getUser:async()=>({error:{message:'expired'}})},
  storage:{from:()=>({upload:async()=>{uploads++;return{};},remove:async()=>{removed++;return{};}})}
};
const handler=createHandler({admin,secret:'TEST-ONLY-SECRET'});
const request=(data=payload,files=[])=>{
  const body=new FormData();body.append('dados',JSON.stringify(data));body.append('chave',crypto.randomUUID());for(const f of files)body.append('arquivos',f);
  return new Request('https://example.invalid',{method:'POST',headers:{Origin:'http://localhost:5500'},body});
};
let response=await handler(request(payload,[image]));assert.equal(response.status,200);assert.equal((await response.json()).protocolo,protocol);assert.equal(uploads,1);assert.equal(stored.p_usuario,null);assert.equal(stored.p_midias.length,1);
existing={id:'existing',protocolo:protocol,denunciante_id:null};response=await handler(request(payload,[image]));assert.equal(response.status,200);assert.equal(uploads,1);existing=null;
writeError=true;response=await handler(request(payload,[image]));assert.equal(response.status,503);assert.equal(removed,1);writeError=false;
response=await handler(request({...payload,vincular:true}));assert.equal(response.status,401);
const authRequest=request({...payload,vincular:true,denunciante_id:'forjado'});
authRequest.headers.set('authorization','Bearer test.'+btoa(JSON.stringify({session_id:'session-id'}))+'.test');
admin.auth.getUser=async()=>({data:{user:{id:'verified-id',email_confirmed_at:'2026-10-26'}}});
response=await handler(authRequest.clone());assert.equal(response.status,401);
validSession=true;response=await handler(authRequest.clone());assert.equal(response.status,200);assert.equal(stored.p_usuario,'verified-id');assert.equal(stored.p_sessao,'session-id');
allow=false;response=await handler(request());assert.equal(response.status,429);allow=true;
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{Origin:'https://untrusted.invalid'}}));assert.equal(response.status,403);
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({protocolo:protocol})}));assert.equal(response.status,200);
for(const file of ['denuncia.js','minhas-denuncias.js','consulta.js'])assert.doesNotMatch(fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8'),/localStorage\.(getItem|setItem)\(["']reports["']/);
console.log('PASS: handler publicado valida dados e assinatura de arquivos, envio anônimo, idempotência, limpeza em falha, sessão obrigatória, limite remoto e origem.');
// Formulário real: falha do servidor preserva campos e não grava falso sucesso local.
const read=file=>fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8');
const dom=new JSDOM(read('denuncia.html'),{url:'http://localhost:5500/denuncia.html',runScripts:'outside-only'});
const w=dom.window;w.lucide={createIcons(){}};w.HTMLElement.prototype.scrollIntoView=function(){};w.eval(read('account-utils.js'));
let sends=0,releaseSend;
w.AQ.authReady=Promise.resolve(null);w.AQ.auth={current:null,message:e=>e.message};
w.AQ.reports={submit:async()=>{sends++;await new Promise(r=>releaseSend=r);throw Error('Falha no servidor de teste');}};
w.eval(read('denuncia.js'));await new Promise(r=>setImmediate(r));
const el=id=>w.document.getElementById(id);
el('description').value=payload.descricao;el('city').value='Cuiabá';el('streetName').value='Rua Teste';el('access').value='facil';el('lgpdConsent').checked=true;
for(const [group,value] of [['typeChips','queimada'],['severityChips','medio'],['riskGroup','nao']])w.document.querySelector(`#${group} [data-value="${value}"]`).click();
const submit=()=>el('reportForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
submit();await new Promise(r=>setImmediate(r));submit();assert.equal(sends,1);
releaseSend();await new Promise(r=>setImmediate(r));
assert.match(el('toast').textContent,/Falha no servidor/);assert.equal(el('description').value,payload.descricao);
assert.equal(w.localStorage.getItem('reports'),null);assert.equal(el('reportForm').querySelector('button[type="submit"]').disabled,false);
dom.window.close();
console.log('PASS: formulário mantém dados em falha, impede envio duplicado e não cria sucesso no localStorage.');
// A mesma interface de anexos é usada pelo cidadão e pela equipe.
const mediaDom=new JSDOM('<main></main>',{url:'https://example.invalid',runScripts:'outside-only'}),mw=mediaDom.window;
mw.eval(read('account-utils.js'));let signedCalls=0,storageError=false,expireLink;
mw.FIRE_FORCE_SUPABASE={};mw.AQ.auth={client:{storage:{from:()=>({createSignedUrl:async(path,seconds)=>{
  signedCalls++;assert.equal(path,'private/test.jpg');assert.equal(seconds,60);
  return storageError?{error:{message:'denied'}}:{data:{signedUrl:'https://example.invalid/link-'+signedCalls}};
}})}}};
mw.setTimeout=callback=>{expireLink=callback;return 1;};mw.clearTimeout=()=>{};
mw.eval(read('reports-client.js'));let notice='';const box=mw.document.querySelector('main');
mw.AQ.reports.mountMedia(box,[{caminho_storage:'private/test.jpg'}],message=>notice=message);
const button=box.querySelector('button'),link=box.querySelector('a');
assert.equal(link.hidden,true);button.click();await new Promise(r=>setImmediate(r));
assert.equal(link.hidden,false);assert.match(link.href,/link-1$/);assert.match(button.textContent,/Renovar/);
button.click();await new Promise(r=>setImmediate(r));assert.equal(signedCalls,2);assert.match(link.href,/link-2$/);
expireLink();assert.equal(link.hidden,true);assert.equal(link.hasAttribute('href'),false);assert.equal(button.disabled,false);
storageError=true;button.click();await new Promise(r=>setImmediate(r));assert.equal(link.hidden,true);assert.match(notice,/Não foi possível abrir/);assert.equal(button.disabled,false);
mediaDom.window.close();
console.log('PASS: anexo gera links privados de 60s, permite renovar e remove links expirados ou acesso negado.');
