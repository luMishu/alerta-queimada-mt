import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {createHandler} from '../supabase/functions/denuncias/handler.mjs';
import {validateReport,validateFiles,validateAudio,AUDIO_DESCRIPTION,MAX_AUDIO} from '../supabase/functions/denuncias/validation.mjs';
const payload={descricao:'TESTE TÉCNICO de uma ocorrência fictícia.',tipo:'queimada',gravidade:'medio',situacao:'ativo',riscoAVidaResposta:'nao',equipeNoLocal:'nao-sei',acesso:'facil',endereco:{municipio:'Cuiabá',nomeVia:'Rua Teste',coordenadas:null},privacidade:{aceito:true},status:'resolvida',denunciante_id:'forjado'};
assert.equal(validateReport(payload).status,undefined);assert.equal(validateReport(payload).denunciante_id,undefined);
for(const acesso of [undefined,null,''])assert.equal(validateReport({...payload,acesso}).acesso,null);
for(const acesso of ['facil','moderado','dificil','apenas-a-pe','nao-sei'])assert.equal(validateReport({...payload,acesso}).acesso,acesso);
for(const acesso of ['invalido',false,0,{}])assert.throws(()=>validateReport({...payload,acesso}),/acesso ao local/);
assert.throws(()=>validateReport({...payload,descricao:'curta'}),/20 a 300/);
// Canal de acompanhamento: só em denúncia vinculada; vazio vira e-mail; anônima nunca tem canal.
assert.equal(validateReport({...payload,vincular:false,canal:'telegram'}).canal,null);
for(const canal of [undefined,null,''])assert.equal(validateReport({...payload,vincular:true,canal}).canal,'email');
for(const canal of ['email','telegram'])assert.equal(validateReport({...payload,vincular:true,canal}).canal,canal);
for(const canal of ['sms','whatsapp',1,{}])assert.throws(()=>validateReport({...payload,vincular:true,canal}),/como quer acompanhar/);
assert.throws(()=>validateReport({...payload,endereco:{municipio:'Cuiabá',coordenadas:{latitude:1,longitude:1}}}),/Mato Grosso/);
await assert.rejects(validateFiles([new File(['script'], 'foto.png',{type:'image/png'})]),/Arquivo inválido/);
// Relato em áudio: escolha explícita; o texto digitado é ignorado e a descrição recebe o texto fixo.
assert.equal(validateReport(payload).relato,'texto');assert.equal(validateReport({...payload,relato:'video'}).relato,'texto');
const audioReport=validateReport({...payload,relato:'audio',descricao:''});assert.equal(audioReport.relato,'audio');assert.equal(audioReport.descricao,AUDIO_DESCRIPTION);assert.ok(AUDIO_DESCRIPTION.length>=20);
assert.equal(validateReport({...payload,relato:'audio',descricao:'<script>texto escondido</script> qualquer'}).descricao,AUDIO_DESCRIPTION);
const bytes=(head,size=16)=>{const b=new Uint8Array(size);b.set(head);return b;};
const webm=new File([bytes([0x1a,0x45,0xdf,0xa3])],'relato.webm',{type:'audio/webm;codecs=opus'});
const ogg=new File([bytes([...'OggS'].map(c=>c.charCodeAt(0)))],'relato.ogg',{type:'audio/ogg;codecs=opus'});
const m4a=new File([bytes([0,0,0,0x18,...'ftypM4A '].map(c=>typeof c==='string'?c.charCodeAt(0):c))],'relato.m4a',{type:'audio/mp4'});
for(const ok of [webm,ogg,m4a])await validateAudio(ok);
await assert.rejects(validateAudio(null),/Grave o áudio/);await assert.rejects(validateAudio('texto'),/Grave o áudio/);
await assert.rejects(validateAudio(new File([bytes([0x1a,0x45,0xdf,0xa3])],'a.wav',{type:'audio/wav'})),/Formato de áudio/);
await assert.rejects(validateAudio(new File(['<html>não é áudio</html>'],'a.webm',{type:'audio/webm'})),/áudio inválido/);
await assert.rejects(validateAudio(new File([],'a.webm',{type:'audio/webm'})),/até 10 MB/);
await assert.rejects(validateAudio(new File([bytes([0x1a,0x45,0xdf,0xa3],MAX_AUDIO+1)],'a.webm',{type:'audio/webm'})),/até 10 MB/);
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
    if(name==='registrar_denuncia'){stored=args;if(writeError)return{error:{message:'db error'}};return{data:{id:args.p_id,protocolo:protocol}};}
    throw Error(name);
  },
  from:()=>({select:()=>({eq:(field,id)=>({maybeSingle:async()=>field==='id'
    ?(readAfterErrorFails?{error:{message:'db unavailable'}}:{data:persistedAfterError?{id}:null})
    :{data:existing}})})}),
  auth:{getUser:async()=>({error:{message:'expired'}})},
  storage:{from:()=>({upload:async()=>{uploads++;return uploads===uploadErrorAt?{error:{message:'upload error'}}:{};},remove:async()=>{removed++;return{};}})}
};
const handler=createHandler({admin,secret:'TEST-ONLY-SECRET'});
const request=(data=payload,files=[])=>{
  const body=new FormData();body.append('dados',JSON.stringify(data));body.append('chave',crypto.randomUUID());for(const f of files)body.append('arquivos',f);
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
// Envio com relato em áudio (anônimo): sobe para o bucket privado como mídia do tipo 'audio'.
const requestAudio=(data,audio,files=[])=>{const body=new FormData();body.append('dados',JSON.stringify(data));body.append('chave',crypto.randomUUID());for(const f of files)body.append('arquivos',f);if(audio)body.append('audio',audio);return new Request('https://example.invalid',{method:'POST',headers:{Origin:'http://localhost:5500'},body});};
let before=uploads;response=await handler(requestAudio({...payload,relato:'audio',descricao:''},webm));assert.equal(response.status,200);assert.equal(uploads,before+1);
assert.equal(stored.p_dados.descricao,AUDIO_DESCRIPTION);assert.equal(stored.p_dados.relato,'audio');assert.equal(stored.p_usuario,null);
const audioMedia=stored.p_midias.at(-1);assert.equal(audioMedia.kind,'audio');assert.equal(audioMedia.type,'audio/webm');assert.match(audioMedia.path,/\/audio-[0-9a-f-]{36}\.webm$/);
response=await handler(requestAudio({...payload,relato:'audio',descricao:''},m4a));assert.equal(response.status,200);assert.match(stored.p_midias.at(-1).path,/\.m4a$/);assert.equal(stored.p_midias.at(-1).type,'audio/mp4');
before=uploads;response=await handler(requestAudio({...payload,relato:'audio',descricao:''},null));assert.equal(response.status,400);assert.match((await response.json()).error,/Grave o áudio/);assert.equal(uploads,before);
response=await handler(requestAudio({...payload,relato:'audio'},new File(['não é áudio'],'x.webm',{type:'audio/webm'})));assert.equal(response.status,400);assert.equal(uploads,before);
// Relato escrito com um áudio junto: o áudio é ignorado, nada extra sobe.
response=await handler(requestAudio(payload,webm));assert.equal(response.status,200);assert.equal(uploads,before);assert.equal(stored.p_midias.length,0);assert.equal(stored.p_dados.relato,'texto');
// Foto + áudio: se o upload do áudio falha, a foto já enviada é removida (nada fica órfão).
const removedBefore=removed;uploadErrorAt=uploads+2;
response=await handler(requestAudio({...payload,relato:'audio'},webm,[image]));assert.equal(response.status,503);assert.equal(removed,removedBefore+1);uploadErrorAt=0;
// Foto + áudio com sucesso: os dois entram como mídias da mesma denúncia.
response=await handler(requestAudio({...payload,relato:'audio'},webm,[image]));assert.equal(response.status,200);assert.deepEqual(stored.p_midias.map(m=>m.kind),['imagem','audio']);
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
for(const [kind,prefix] of [['envio','envio:'],['consulta','consulta:']]){
  allow=key=>!key.startsWith(prefix);limitKeys.length=0;
  response=await handler(kind==='envio'?request():new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({protocolo:protocol})}));
  assert.equal(response.status,429);assert.equal(limitKeys.length,1);assert.ok(limitKeys[0].startsWith(prefix));assert.ok(!limitKeys.includes(kind+'-global'));
}
allow=true;
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{Origin:'https://untrusted.invalid'}}));assert.equal(response.status,403);
response=await handler(new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({protocolo:protocol})}));assert.equal(response.status,200);
for(const file of ['denuncia.js','minhas-denuncias.js','consulta.js'])assert.doesNotMatch(fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8'),/localStorage\.(getItem|setItem)\(["']reports["']/);
console.log('PASS: handler publicado valida dados e assinatura de arquivos, envio anônimo, idempotência, limpeza em falha, sessão obrigatória, limite remoto e origem.');
console.log('PASS: falha antes da gravação limpa uploads; resposta perdida ou resultado incerto da gravação preservam as fotos.');
// Formulário real: falha do servidor preserva campos e não grava falso sucesso local.
const read=file=>fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8');
const dom=new JSDOM(read('denuncia.html'),{url:'http://localhost:5500/denuncia.html',runScripts:'outside-only'});
const w=dom.window;w.lucide={createIcons(){}};w.HTMLElement.prototype.scrollIntoView=function(){};w.eval(read('account-utils.js'));
let sends=0,releaseSend,submittedPayload;
w.AQ.authReady=Promise.resolve(null);w.AQ.auth={current:null,message:e=>e.message};
w.AQ.reports={submit:async data=>{sends++;submittedPayload=data;await new Promise(r=>releaseSend=r);throw Error('Falha no servidor de teste');}};
w.eval(read('denuncia.js'));await new Promise(r=>setImmediate(r));
const el=id=>w.document.getElementById(id);
el('description').value=payload.descricao;el('city').value='Cuiabá';el('streetName').value='Rua Teste';el('lgpdConsent').checked=true;
assert.equal(el('access').value,'');assert.equal(el('access').required,false);
for(const [group,value] of [['typeChips','queimada'],['severityChips','medio'],['riskGroup','nao']])w.document.querySelector(`#${group} [data-value="${value}"]`).click();
const submit=()=>el('reportForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
submit();await new Promise(r=>setImmediate(r));submit();assert.equal(sends,1);
assert.equal(submittedPayload.acesso,null);assert.equal(el('accessField').classList.contains('error'),false);
releaseSend();await new Promise(r=>setImmediate(r));
assert.match(el('toast').textContent,/Falha no servidor/);assert.equal(el('description').value,payload.descricao);
assert.equal(w.localStorage.getItem('reports'),null);assert.equal(el('reportForm').querySelector('button[type="submit"]').disabled,false);
assert.equal(submittedPayload.relato,'texto');
// Relato em áudio: escolher "Gravar áudio" esconde o texto e exige a gravação antes de enviar.
const pick=value=>w.document.querySelector(`#relatoGroup [data-value="${value}"]`).click();
pick('audio');assert.equal(el('descriptionField').style.display,'none');assert.equal(el('audioField').style.display,'');
submit();await new Promise(r=>setImmediate(r));assert.equal(sends,1);assert.equal(el('audioField').classList.contains('error'),true);assert.match(el('audioError').textContent,/Grave um áudio/);
// Navegador sem gravação: avisa para usar Escrever.
el('audioRecord').click();await new Promise(r=>setImmediate(r));assert.match(el('audioError').textContent,/não grava áudio/);
// Gravação simulada: microfone, MediaRecorder e relógio falsos.
let fakeNow=1e12,stoppedTracks=0,submittedAudio;w.Date.now=()=>fakeNow;w.URL.createObjectURL=()=>'blob:gravado';w.URL.revokeObjectURL=()=>{};
w.navigator.mediaDevices={getUserMedia:async()=>({getTracks:()=>[{stop(){stoppedTracks++;}}]})};
w.MediaRecorder=class{static isTypeSupported(t){return t==='audio/webm;codecs=opus';}constructor(stream,opts){this.mimeType=opts.mimeType;this.state='inactive';}start(){this.state='recording';}stop(){this.state='inactive';this.ondataavailable({data:new w.Blob(['x'],{type:this.mimeType})});this.onstop();}};
el('audioRecord').click();await new Promise(r=>setImmediate(r));assert.match(el('audioRecord').textContent,/Parar/);
fakeNow+=1000;el('audioRecord').click();assert.match(el('audioError').textContent,/curto demais/);assert.equal(stoppedTracks,1);
el('audioRecord').click();await new Promise(r=>setImmediate(r));fakeNow+=7000;el('audioRecord').click();
assert.equal(el('audioPreview').getAttribute('src'),'blob:gravado');assert.equal(el('audioPreview').style.display,'');assert.equal(el('audioRecord').style.display,'none');assert.match(el('audioTimer').textContent,/0:07/);
w.AQ.reports.submit=async(data,files,key,audioArg)=>{sends++;submittedPayload=data;submittedAudio=audioArg;throw Error('Falha no servidor de teste');};
submit();await new Promise(r=>setImmediate(r));
assert.equal(submittedPayload.relato,'audio');assert.equal(submittedPayload.descricao,null);assert.equal(submittedAudio.type,'audio/webm;codecs=opus');
// Apagar e gravar de novo; voltar para Escrever mantém o texto e não envia áudio.
el('audioDiscard').click();assert.equal(el('audioPreview').style.display,'none');assert.equal(el('audioRecord').style.display,'');
pick('texto');assert.equal(el('descriptionField').style.display,'');assert.equal(el('audioField').style.display,'none');assert.equal(el('description').value,payload.descricao);
submit();await new Promise(r=>setImmediate(r));assert.equal(submittedPayload.relato,'texto');assert.equal(submittedAudio,null);
dom.window.close();
console.log('PASS: acesso opcional aceita envio em branco no formulário e servidor, rejeita escolhas inválidas, preserva dados em falha e impede duplicação; relato escrito ou em áudio (gravar, ouvir, apagar) com o áudio exigido só na opção de áudio.');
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
// Relato em áudio: bloco próprio, toca da memória (link de 60 s pode expirar) e, sem CORS, direto do link.
const audioDom=new JSDOM('<main></main>',{url:'https://example.invalid',runScripts:'outside-only'}),aw=audioDom.window;
aw.eval(read('account-utils.js'));aw.FIRE_FORCE_SUPABASE={};
aw.AQ.auth={client:{storage:{from:()=>({createSignedUrl:async(path,seconds)=>{assert.equal(path,'private/relato.webm');assert.equal(seconds,60);return{data:{signedUrl:'https://example.invalid/audio-link'}};}})}}};
let fetchMode='ok',plays=0;aw.HTMLMediaElement.prototype.play=function(){plays++;return Promise.resolve();};
aw.fetch=async url=>{assert.equal(url,'https://example.invalid/audio-link');if(fetchMode==='cors')throw new aw.TypeError('Failed to fetch');return{ok:fetchMode==='ok',blob:async()=>new aw.Blob(['x'],{type:'audio/webm'})};};
aw.URL.createObjectURL=()=>'blob:audio-1';aw.URL.revokeObjectURL=()=>{};
aw.eval(read('reports-client.js'));
const mountAudioBox=()=>{const main=aw.document.querySelector('main');main.innerHTML='';aw.AQ.reports.mountMedia(main,[{caminho_storage:'private/relato.webm',tipo_midia:'audio'},{caminho_storage:'private/test.jpg',tipo_midia:'imagem'}],m=>notice=m);return main;};
let audioBox=mountAudioBox();
assert.deepEqual([...audioBox.querySelectorAll('h4')].map(h=>h.textContent),['Relato em áudio','Anexos privados']);
let player=audioBox.querySelector('audio'),listen=audioBox.querySelector('.private-media-audio button');
assert.equal(player.style.display,'none');assert.match(listen.textContent,/Ouvir áudio/);assert.match(audioBox.querySelector('.private-media-item button').textContent,/Abrir anexo 1/);
listen.click();await new Promise(r=>setTimeout(r,0));
assert.equal(player.getAttribute('src'),'blob:audio-1');assert.equal(player.style.display,'');assert.equal(listen.style.display,'none');assert.equal(plays,1);
fetchMode='cors';audioBox=mountAudioBox();player=audioBox.querySelector('audio');audioBox.querySelector('.private-media-audio button').click();await new Promise(r=>setTimeout(r,0));
assert.equal(player.getAttribute('src'),'https://example.invalid/audio-link');
fetchMode='fail';notice='';audioBox=mountAudioBox();player=audioBox.querySelector('audio');audioBox.querySelector('.private-media-audio button').click();await new Promise(r=>setTimeout(r,0));
assert.equal(player.style.display,'none');assert.match(notice,/carregar o áudio/);
audioDom.window.close();
console.log('PASS: anexo gera links privados de 60s, permite renovar e remove links expirados ou acesso negado; relato em áudio toca da memória para equipe e denunciante.');
