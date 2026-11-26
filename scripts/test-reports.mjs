import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {createHandler} from '../supabase/functions/denuncias/handler.mjs';
import {validateReport,validateFiles} from '../supabase/functions/denuncias/validation.mjs';
const payload={descricao:'TESTE TÉCNICO de uma ocorrência fictícia.',tipo:'queimada',gravidade:'medio',situacao:'ativo',riscoAVidaResposta:'nao',equipeNoLocal:'nao-sei',acesso:'facil',endereco:{municipio:'Cuiabá',nomeVia:'Rua Teste',coordenadas:null},privacidade:{aceito:true},status:'resolvida',denunciante_id:'forjado'};
assert.equal(validateReport(payload).status,undefined);assert.equal(validateReport(payload).denunciante_id,undefined);
assert.throws(()=>validateReport({...payload,relato:'audio',descricao:''}),/Grave um áudio/);
assert.equal(validateReport({...payload,relato:'audio',descricao:''},true).relato,'audio');
assert.throws(()=>validateReport({...payload,relato:'texto'},true),/apenas uma forma/);
assert.throws(()=>validateReport({...payload,canal:'telegram'}),/Entre na sua conta/);
assert.equal(validateReport({...payload,canal:'telegram',vincular:true}).canal,'telegram');
assert.equal(validateReport(payload).canal,'email');
for(const acesso of [undefined,null,''])assert.equal(validateReport({...payload,acesso}).acesso,null);
for(const acesso of ['facil','moderado','dificil','apenas-a-pe','nao-sei'])assert.equal(validateReport({...payload,acesso}).acesso,acesso);
for(const acesso of ['invalido',false,0,{}])assert.throws(()=>validateReport({...payload,acesso}),/acesso ao local/);
assert.throws(()=>validateReport({...payload,descricao:'curta'}),/20 a 300/);
assert.throws(()=>validateReport({...payload,endereco:{municipio:'Cuiabá',coordenadas:{latitude:1,longitude:1}}}),/Mato Grosso/);
await assert.rejects(validateFiles([new File(['script'], 'foto.png',{type:'image/png'})]),/Arquivo inválido/);
const image=new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'teste.png',{type:'image/png'});
await validateFiles([image]);
const protocol='QMD-2026-'+'A'.repeat(32);
let allow=true,existing=null,writeError=false,stored=null,uploads=0,removed=0,validSession=false,persistedAfterError=false,readAfterErrorFails=false,uploadErrorAt=0;
const limitKeys=[];
const admin={
  rpc:async(name,args)=>{
    if(name==='consumir_limite_denuncias'){limitKeys.push(args.p_chave);return{data:typeof allow==='function'?allow(args.p_chave):allow};}
    if(name==='verificar_sessao_denuncia')return{data:validSession};
    if(name==='consultar_denuncia_publica')return{data:{protocolo:protocol,status:'recebida',municipio:'Cuiabá'}};
    if(name==='registrar_denuncia'||name==='registrar_denuncia_com_comprovante'){stored=args;if(writeError)return{error:{message:'db error'}};return{data:{id:args.p_id,protocolo:protocol}};}
    throw Error(name);
  },
  from:()=>({select:()=>({eq:(field,id)=>({maybeSingle:async()=>field==='id'
    ?(readAfterErrorFails?{error:{message:'db unavailable'}}:{data:persistedAfterError?{id}:null})
    :{data:existing}})})}),
  auth:{getUser:async()=>({error:{message:'expired'}})},
  storage:{from:()=>({upload:async()=>{uploads++;return uploads===uploadErrorAt?{error:{message:'upload error'}}:{};},remove:async()=>{removed++;return{};}})}
};
const handler=createHandler({admin,secret:'TEST-ONLY-SECRET'});
const request=(data=payload,files=[],proof=null,recording=null)=>{
  const body=new FormData();body.append('dados',JSON.stringify(data));body.append('chave',crypto.randomUUID());for(const f of files)body.append('arquivos',f);if(proof)body.append('comprovante',proof);if(recording)body.append('audio',recording);
  return new Request('https://example.invalid',{method:'POST',headers:{Origin:'http://localhost:5500'},body});
};
let response=await handler(request({...payload,acesso:null},[image]));assert.equal(response.status,200);assert.equal((await response.json()).protocolo,protocol);assert.equal(uploads,1);assert.equal(stored.p_usuario,null);assert.equal(stored.p_midias.length,1);assert.equal(stored.p_dados.acesso,null);
existing={id:'existing',protocolo:protocol,denunciante_id:null};response=await handler(request(payload,[image]));assert.equal(response.status,200);assert.equal(uploads,1);existing=null;
uploadErrorAt=uploads+2;response=await handler(request(payload,[image,image]));assert.equal(response.status,503);assert.equal(removed,1);uploadErrorAt=0;
writeError=true;response=await handler(request(payload,[image]));assert.equal(response.status,503);assert.equal(removed,1);writeError=false;
// Commit pode ter ocorrido mesmo quando a resposta da RPC falha. Não perder
// a foto referenciada; uma falha de leitura também não comprova ausência.
writeError=true;persistedAfterError=true;response=await handler(request(payload,[image]));assert.equal(response.status,503);assert.equal(removed,1);
persistedAfterError=false;readAfterErrorFails=true;response=await handler(request(payload,[image]));assert.equal(response.status,503);assert.equal(removed,1);
readAfterErrorFails=false;writeError=false;
response=await handler(request({...payload,vincular:true}));assert.equal(response.status,401);
const authRequest=request({...payload,vincular:true,denunciante_id:'forjado'});
authRequest.headers.set('authorization','Bearer test.'+btoa(JSON.stringify({session_id:'session-id'}))+'.test');
admin.auth.getUser=async()=>({data:{user:{id:'verified-id',email_confirmed_at:'2026-10-26'}}});
response=await handler(authRequest.clone());assert.equal(response.status,401);
validSession=true;response=await handler(authRequest.clone());assert.equal(response.status,200);assert.equal(stored.p_usuario,'verified-id');assert.equal(stored.p_sessao,'session-id');
allow=false;response=await handler(request());assert.equal(response.status,429);allow=true;
// O limite por origem vem antes do global: quem já estourou o seu não consome o de todos.
limitKeys.length=0;response=await handler(request());assert.equal(response.status,200);
assert.equal(limitKeys.length,2);assert.ok(limitKeys[0].startsWith('envio:'));assert.equal(limitKeys[1],'envio-global');
allow=key=>!key.startsWith('envio:');limitKeys.length=0;
response=await handler(request());assert.equal(response.status,429);
assert.equal(limitKeys.length,1);assert.ok(limitKeys[0].startsWith('envio:'));
allow=true;limitKeys.length=0;
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{Origin:'https://untrusted.invalid'}}));assert.equal(response.status,403);
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({protocolo:protocol})}));assert.equal(response.status,403);
assert.equal(limitKeys.length,0);
assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
const dadosDuplicados=new FormData();
dadosDuplicados.append('dados',JSON.stringify(payload));
dadosDuplicados.append('dados',JSON.stringify(payload));
response=await handler(new Request('https://example.invalid',{method:'POST',body:dadosDuplicados}));
assert.equal(response.status,400);
assert.match((await response.json()).error,/campos repetidos/);
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'multipart/form-data'},body:'incompleto'}));
assert.equal(response.status,400);
const proof='a'.repeat(64);
const audio=new File([new Uint8Array([0x1a,0x45,0xdf,0xa3]), 'A_OPUS'], 'relato.webm', {type:'audio/webm'});
response=await handler(request({...payload,relato:'audio',descricao:''},[],proof,audio));
assert.equal(response.status,200);
assert.equal((await response.json()).vinculoDisponivel,true);
assert.equal(stored.p_midias[0].kind,'audio');
assert.equal(stored.p_dados.descricao,'');
assert.match(stored.p_hash,/^[a-f0-9]{64}$/);
assert.notEqual(stored.p_hash,proof);
assert.equal((await handler(request({...payload,descricao:''},[image]))).status,400);
assert.equal((await handler(request({...payload,descricao:''},[new File(['texto'],'falso.webm',{type:'audio/webm'})],proof))).status,400);
console.log('PASS: áudio aceito sem texto e comprovante armazenado somente como hash.');
for(const file of ['denuncia.js','minhas-denuncias.js'])assert.doesNotMatch(fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8'),/localStorage\.(getItem|setItem)\(["']reports["']/);
console.log('PASS: handler publicado valida dados e assinatura de arquivos, envio anônimo, idempotência, limpeza em falha, sessão obrigatória, limite remoto e origem.');
console.log('PASS: falha antes da gravação limpa uploads; resposta perdida ou resultado incerto da gravação preservam as fotos.');
// Formulário real: falha do servidor preserva campos e não grava falso sucesso local.
const read=file=>fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8');
const dom=new JSDOM(read('denuncia.html'),{url:'http://localhost:5500/denuncia.html',runScripts:'outside-only'});
const w=dom.window;w.lucide={createIcons(){}};w.HTMLElement.prototype.scrollIntoView=function(){};w.eval(read('account-utils.js'));w.eval(read('dados/municipios.js'));w.eval(read('js/municipios.js'));
let sends=0,releaseSend,submittedPayload,submittedRecording,recording;
w.FFAudio={draftFiles:()=>[],has:()=>!!recording,file:()=>recording,isRecording:()=>false};
w.AQ.authReady=Promise.resolve(null);w.AQ.auth={current:null,message:e=>e.message};
w.AQ.reportClaim={prepare:async()=>({secret:proof,submissionKey:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"})};
w.AQ.reports={submit:async (data,files,key,proof,recording)=>{sends++;submittedPayload=data;submittedRecording=recording;await new Promise(r=>releaseSend=r);throw Error('Falha no servidor de teste');}};
w.eval(read('denuncia.js'));await new Promise(r=>setImmediate(r));
const el=id=>w.document.getElementById(id);
el('description').value=payload.descricao;el('city').value='Cuiabá';el('streetName').value='Rua Teste';el('lgpdConsent').checked=true;
assert.equal(el('access').value,'');assert.equal(el('access').required,false);
for(const [group,value] of [['typeChips','queimada'],['riskGroup','nao']])w.document.querySelector(`#${group} [data-value="${value}"]`).click();
const submit=()=>el('reportForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
assert.throws(()=>validateReport({...payload,gravidade:undefined}),/tamanho estimado do fogo/);
submit();
assert.equal(sends,0);
assert.equal(el('severityError').classList.contains('show'),true);
const severity=el('severityChips').querySelector('[data-value="medio"]');
assert.equal(w.document.activeElement.closest('#severityChips'),el('severityChips'));
severity.click();
assert.equal(severity.getAttribute('aria-pressed'),'true');
assert.equal(el('severityError').classList.contains('show'),false);
submit();await new Promise(r=>setImmediate(r));submit();assert.equal(sends,1);
assert.equal(submittedPayload.acesso,null);assert.equal(el('accessField').classList.contains('error'),false);
releaseSend();await new Promise(r=>setImmediate(r));
assert.match(el('toast').textContent,/Falha no servidor/);assert.equal(el('description').value,payload.descricao);
assert.equal(w.localStorage.getItem('reports'),null);assert.equal(el('reportForm').querySelector('button[type="submit"]').disabled,false);
assert.equal(submittedPayload.relato,'texto');
assert.equal(submittedRecording,undefined);
assert.equal(el('descriptionField').hidden,false);
assert.equal(el('audioCard').hidden,false);
el('description').value='';
submit();
assert.equal(sends,1);
assert.match(el('toast').textContent,/ou grave um áudio/);
recording=audio;
submit();await new Promise(r=>setImmediate(r));
assert.equal(sends,2);
assert.equal(submittedPayload.relato,'audio');
assert.equal(submittedPayload.descricao,null);
assert.equal(submittedRecording,audio);
releaseSend();await new Promise(r=>setImmediate(r));
dom.window.close();
console.log('PASS: texto e gravação sempre visíveis, envio vazio bloqueado e áudio aceito sem descrição.');
console.log('PASS: acesso opcional aceita envio em branco no formulário e servidor, rejeita escolhas inválidas, preserva dados em falha e impede duplicação.');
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

const citizenDom = new JSDOM(read('minhas-denuncias.html'), {
  url: 'http://localhost:5500/minhas-denuncias.html',
  runScripts: 'outside-only',
});
const citizen = citizenDom.window;
const citizenPage = citizen.document;
const profile = { id: 'citizen', perfil: 'cidadao', nome: 'Ana Teste' };
let listUnavailable = false;
citizen.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
citizen.HTMLDialogElement.prototype.close = function () { this.open = false; };
citizen.AQ = {
  authReady: Promise.resolve(profile),
  auth: { current: profile, updateEmailPreference: async (id,enabled) => { assert.equal(id,profile.id);return enabled; } },
  reports: {
    async mine() {
      if (listUnavailable) throw Error('Servidor indisponível');
      return [{
        id: 'report', protocolo: protocol, status: 'analise', tipo: 'queimada',
        criadaEm: Date.now(), descricao: payload.descricao, endereco: payload.endereco,
        arquivos: [{ id: 'foto' }],
        historico: [{ status: 'analise', data: Date.now(), nota: 'Equipe acionada' }],
      }];
    },
    mountMedia(host, files) {
      assert.equal(files[0].id, 'foto');
      host.textContent = 'Anexo privado';
    },
  },
};
const renderCitizen = () => new Promise(resolve => setImmediate(resolve));
try {
  citizen.eval(read('bibliotecas/vue/vue.global.prod.js'));
  citizen.eval(read('minhas-denuncias.js'));
  await renderCitizen();
  assert.match(citizenPage.querySelector('.citizen-greeting').textContent, /Ana/);
  const email=citizenPage.getElementById('citizenEmailNotice');
  email.checked=true;
  email.dispatchEvent(new citizen.Event('change'));
  await renderCitizen();
  assert.equal(email.checked,true);
  assert.match(email.closest('.participation-details').textContent,/Avisos ativados/);
  assert.match(citizenPage.getElementById('reportList').textContent, /Cuiabá/);

  const search = citizenPage.querySelector('input[type="search"]');
  search.value = 'sem registro';
  search.dispatchEvent(new citizen.Event('input'));
  await renderCitizen();
  assert.equal(citizenPage.querySelectorAll('.report-open').length, 0);
  citizenPage.querySelector('#emptyState button').click();
  await renderCitizen();

  citizenPage.querySelector('.report-open').click();
  await renderCitizen();
  assert.equal(citizenPage.querySelector('dialog').open, true);
  assert.match(citizenPage.querySelector('.citizen-history').textContent, /Equipe acionada/);
  assert.match(citizenPage.querySelector('.citizen-attachments').textContent, /Anexo privado/);

  listUnavailable = true;
  citizenPage.querySelector('.citizen-refresh').click();
  await renderCitizen();
  assert.equal(citizenPage.querySelector('dialog').open, false);
  assert.equal(citizenPage.querySelectorAll('.report-open').length, 0);
  assert.match(citizenPage.querySelector('.citizen-notice').textContent, /Servidor indisponível/);
} finally {
  citizenDom.window.close();
}
console.log('PASS: painel do cidadão renderiza busca, histórico, anexos e falha de carregamento.');

const claimDom = new JSDOM('<body></body>', {
  url: 'https://example.invalid/minhas-denuncias.html',
  runScripts: 'outside-only',
});
const claimWindow = claimDom.window;
claimWindow.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
const claimProfile = { id: 'citizen', perfil: 'cidadao', email: 'citizen@example.invalid' };
const claimKey = 'denuncia_comprovante';
const ticket = { protocol, proof, until: Date.now() + 10000 };
let attempts = 0;
claimWindow.AQ = {
  authReady: Promise.resolve(claimProfile),
  reports: {
    async claim(secret, account) {
      assert.equal(secret, proof);
      assert.equal(account, claimProfile.id);
      attempts++;
      throw Error('Servidor indisponível');
    },
  },
};
claimWindow.sessionStorage.setItem(claimKey, JSON.stringify(ticket));
try {
  claimWindow.eval(read('js/vinculo-servidor.js'));
  await renderCitizen();
  const prompt = claimWindow.document.querySelector('dialog');
  assert.equal(prompt.open, true);
  assert.match(prompt.textContent, /citizen@example.invalid/);
  prompt.querySelector('[data-claim]').click();
  await renderCitizen();
  assert.equal(attempts, 1);
  assert.match(prompt.querySelector('[role="alert"]').textContent, /indisponível/);
  assert.deepEqual(JSON.parse(claimWindow.sessionStorage.getItem(claimKey)), ticket);
} finally {
  claimDom.window.close();
}
console.log('PASS: confirmação usa conta e comprovante após login; falha preserva nova tentativa.');

const submissionDom = new JSDOM('<body></body>', {
  url: 'https://example.invalid/denuncia.html', runScripts: 'outside-only',
});
const submissionWindow = submissionDom.window;
submissionWindow.AQ = {};
submissionWindow.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
Object.defineProperty(submissionWindow.crypto, 'subtle', { value: crypto.subtle });
submissionWindow.TextEncoder = TextEncoder;
try {
  submissionWindow.eval(read('js/vinculo-servidor.js'));
  const {secret,submissionKey}=await submissionWindow.AQ.reportClaim.prepare();
  assert.match(secret,/^[a-f0-9]{64}$/);
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  assert.equal(submissionKey.replaceAll('-',''),hash.slice(0,12)+'4'+hash.slice(13,16)+'8'+hash.slice(17,32));
  submissionWindow.AQ.reportClaim.offer(secret,null);
  const dialog=submissionWindow.document.querySelector('dialog');
  assert.match(dialog.textContent,/Denúncia enviada com sucesso/);
  assert.equal(dialog.querySelector('[data-claim]').textContent,'Entrar ou criar conta');
  assert.equal(JSON.parse(submissionWindow.sessionStorage.getItem('denuncia_comprovante')).proof,secret);
  assert.doesNotMatch(dialog.textContent,new RegExp(secret));
} finally {
  submissionDom.window.close();
}
console.log('PASS: confirmação de envio anônimo oferece login e guarda o comprovante oculto.');

// Formulário: todas as pendências de uma vez, ponto fora de MT, limites do servidor,
// Cancelar sem erros sobrando, ponto do rascunho visível e protocolo na confirmação.
{
  const formDom=new JSDOM(read('denuncia.html'),{url:'http://localhost:5500/denuncia.html',runScripts:'outside-only'});
  const fw=formDom.window;
  try{
    fw.lucide={createIcons(){}};fw.HTMLElement.prototype.scrollIntoView=function(){};
    fw.eval(read('account-utils.js'));fw.eval(read('dados/municipios.js'));fw.eval(read('js/municipios.js'));
    fw.sessionStorage.setItem('denuncia_draft',JSON.stringify({tipo:'queimada',risco:'nao',gravidade:'medio',descricao:payload.descricao,municipio:'Cuiabá',coordenadas:{latitude:-23.55,longitude:-46.63},_salvoEm:Date.now()}));
    let enviados=0,oferta=null;
    fw.FFAudio={draftFiles:()=>[],has:()=>false,file:()=>null,isRecording:()=>false,clear(){},deleteDraft:async()=>{}};
    fw.AQ.authReady=Promise.resolve(null);fw.AQ.auth={current:null,message:e=>e.message};
    fw.AQ.reportClaim={prepare:async()=>({secret:'b'.repeat(64),submissionKey:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}),offer:(proof,perfil,protocolo)=>{oferta={proof,protocolo};}};
    fw.AQ.reports={submit:async()=>{enviados++;return {id:'x',protocolo:'QMD-2026-'+'C'.repeat(32)};}};
    fw.eval(read('denuncia.js'));await new Promise(r=>setImmediate(r));
    const $=id=>fw.document.getElementById(id);
    const enviar=()=>$('reportForm').dispatchEvent(new fw.Event('submit',{cancelable:true}));
    // Rascunho com ponto: aparece na tela antes do mapa, e fora de MT bloqueia o envio.
    assert.match($('coordReadout').textContent,/-23\.55000, -46\.63000/);
    assert.equal($('mapError').classList.contains('show'),true);
    enviar();await new Promise(r=>setImmediate(r));
    assert.equal(enviados,0);
    assert.match($('formIssues').textContent,/Ponto no mapa/);
    assert.match($('formIssues').textContent,/Termos de privacidade/);
    // Os limites do HTML acompanham o servidor.
    assert.equal($('contact').maxLength,150);assert.equal($('streetName').maxLength,150);assert.equal($('reference').maxLength,300);
    $('contact').value='6'.repeat(151);enviar();await new Promise(r=>setImmediate(r));
    assert.match($('formIssues').textContent,/Contato — use no máximo 150/);
    // Cancelar limpa tudo, inclusive tipo, risco e a lista.
    $('cancelBtn').click();
    for(const id of ['typeChips','riskGroup','severityChips'])assert.equal($(id).classList.contains('error'),false,id);
    for(const id of ['typeError','riskError','severityError','mapError'])assert.equal($(id).classList.contains('show'),false,id);
    assert.equal($('formIssues').hidden,true);
    // Formulário vazio: todas as pendências na primeira tentativa, inclusive os termos.
    enviar();await new Promise(r=>setImmediate(r));
    const itens=[...$('formIssues').querySelectorAll('li')].map(li=>li.textContent);
    for(const nome of ['Tipo de ocorrência','Relato','Risco à vida','Município','Endereço ou ponto de referência','Tamanho estimado do fogo','Termos de privacidade'])
      assert.ok(itens.some(t=>t.startsWith(nome)),nome);
    assert.match($('toast').textContent,/Faltam 7 itens/);
    // Envio válido: o protocolo devolvido pelo servidor chega à confirmação.
    for(const [g,v] of [['typeChips','queimada'],['riskGroup','nao'],['severityChips','medio']])fw.document.querySelector(`#${g} [data-value="${v}"]`).click();
    $('description').value=payload.descricao;$('city').value='Cuiabá';$('streetName').value='Rua Teste';$('lgpdConsent').checked=true;
    enviar();await new Promise(r=>setTimeout(r,20));
    assert.equal(enviados,1);
    assert.equal(oferta.protocolo,'QMD-2026-'+'C'.repeat(32));
  }finally{formDom.window.close();}
  // A caixa do protocolo só aceita o formato do servidor e não usa innerHTML com o valor.
  const protoDom=new JSDOM('<body><div id="c"></div></body>',{url:'http://localhost:5500/denuncia.html',runScripts:'outside-only'});
  try{
    protoDom.window.AQ={};protoDom.window.eval(read('js/vinculo-servidor.js'));
    const c=protoDom.window.document.getElementById('c');
    protoDom.window.AQ.mostrarProtocolo(c,'<img src=x>');assert.equal(c.children.length,0);
    protoDom.window.AQ.mostrarProtocolo(c,'QMD-2026-'+'D'.repeat(32));assert.match(c.textContent,/QMD-2026-D{32}/);
  }finally{protoDom.window.close();}
}
console.log('PASS: formulário lista todas as pendências, barra ponto fora de MT e textos acima do limite, Cancelar limpa os avisos e a confirmação mostra o protocolo.');
