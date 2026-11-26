import assert from 'node:assert/strict';
import {createTelegramWebhook} from '../supabase/functions/telegram-webhook/handler.mjs';
import {createTelegramHandler} from '../supabase/functions/telegram-notify/handler.mjs';
import {telegramMessage} from '../supabase/functions/telegram-notify/template.mjs';
const BOT='123456:TEST-ONLY-BOT-TOKEN',SECRET='test-webhook-secret-0123456789';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status});

// Webhook: origem provada pelo cabeçalho secreto; só conversa privada; vínculo e /parar pelo banco.
const rpcCalls=[],replies=[];let linkResult='Maria',linkError=null,attempts=0,attemptLimit=Infinity,linkedName=null;
const admin={rpc:async(name,args)=>{
  if(name==='consumir_limite_denuncias'){assert.equal(args.p_chave,'telegram-vinculo:'+42);assert.equal(args.p_limite,10);return{data:++attempts<=attemptLimit,error:null};}
  rpcCalls.push([name,args]);
  if(name==='confirmar_vinculo_telegram')return{data:linkResult,error:linkError};
  if(name==='desvincular_telegram_chat')return{data:args.p_chat_id===42,error:null};
  if(name==='nome_vinculo_telegram')return{data:linkedName,error:null};
  throw Error(name);}};
const transport=async(url,args)=>{assert.equal(url,`https://api.telegram.org/bot${BOT}/sendMessage`);const body=JSON.parse(args.body);assert.equal(body.parse_mode,'HTML');replies.push(body);return json({ok:true});};
const webhook=createTelegramWebhook({admin,botToken:BOT,webhookSecret:SECRET,transport});
const post=(body,secret=SECRET)=>webhook(new Request('https://example.invalid',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify(body)}));
const message=(text,chat={id:42,type:'private'})=>({update_id:1,message:{chat,text}});
const confirms=()=>rpcCalls.filter(([name])=>name==='confirmar_vinculo_telegram').length;
const token='a'.repeat(64);
assert.equal((await post(message('/start '+token),'segredo-errado')).status,401);
assert.equal((await post(message('/start '+token),'')).status,401);
assert.equal((await webhook(new Request('https://example.invalid',{method:'GET'}))).status,405);
assert.equal((await createTelegramWebhook({admin,botToken:BOT,transport})(new Request('https://example.invalid',{method:'POST',headers:{'x-telegram-bot-api-secret-token':''},body:'{}'}))).status,401);
assert.equal(rpcCalls.length,0);assert.equal(replies.length,0);
// Grupo, canal e mensagens sem texto são ignorados, sempre com 200.
for(const body of [message('/start '+token,{id:-100,type:'group'}),{update_id:2,message:{chat:{id:42,type:'private'},photo:[{}]}},{update_id:3,edited_message:{}},{update_id:4}])assert.equal((await post(body)).status,200);
assert.equal(rpcCalls.length,0);assert.equal(replies.length,0);
// /start com código válido conecta e saúda pelo primeiro nome, com inicial maiúscula.
assert.equal((await post(message('/start '+token))).status,200);
assert.deepEqual(rpcCalls.at(-1),['confirmar_vinculo_telegram',{p_token:token,p_chat_id:42}]);
assert.match(replies.at(-1).text,/Pronto, Maria!/);assert.equal(replies.at(-1).chat_id,42);
linkResult='joao';await post(message('/start '+token));assert.match(replies.at(-1).text,/Pronto, Joao!/);
linkResult='tudo certo';await post(message('/start '+token));assert.match(replies.at(-1).text,/<b>Pronto!<\/b>/);
// O nome vem do banco: nunca vira formatação.
linkResult='<i>Ana</i>';await post(message('/start '+token));assert.equal(replies.at(-1).text.includes('<i>Ana'),false);assert.match(replies.at(-1).text,/&lt;i&gt;Ana&lt;\/i&gt;/);
assert.equal(JSON.stringify(replies).includes(BOT),false);
// Código inválido/expirado, sem código, com formato estranho e erro do banco não conectam nada.
linkResult=null;await post(message('/start '+token));assert.match(replies.at(-1).text,/não funcionou/);assert.match(replies.at(-1).text,/Gerar novo código/);
const before=confirms();await post(message('/start'));assert.match(replies.at(-1).text,/Acompanhar pelo Telegram/);assert.match(replies.at(-1).text,/Como começar/);
await post(message('/start ' + 'x'.repeat(65)));await post(message('/start a b'));await post(message('oi'));await post(message('Obrigado'));await post(message('K7P2-QX9M-AB'));await post(message('código K7P2QX9M'));assert.equal(confirms(),before);
// Quem já está conectado recebe uma saudação, não o passo a passo; /ajuda sempre explica.
linkedName='joao';await post(message('oi'));assert.match(replies.at(-1).text,/Oi, Joao! Seu Telegram já está conectado/);
await post(message('/start'));assert.match(replies.at(-1).text,/já está conectado/);
await post(message('/ajuda'));assert.match(replies.at(-1).text,/Como começar/);
linkedName='<b>x</b>';await post(message('oi'));assert.equal(replies.at(-1).text.includes('<b>x'),false);
linkedName='';await post(message('oi'));assert.match(replies.at(-1).text,/^👋 Oi! Seu Telegram/);linkedName=null;
// Código colado sozinho (quando o app abre o chat sem enviá-lo): com hífen, espaço ou junto.
linkResult='Maria';
for(const pasted of ['K7P2-QX9M','k7p2 qx9m','K7P2QX9M','  K7P2-QX9M  ']){await post(message(pasted));assert.deepEqual(rpcCalls.at(-1),['confirmar_vinculo_telegram',{p_token:pasted.trim(),p_chat_id:42}]);assert.match(replies.at(-1).text,/Pronto, Maria!/);}
// Limite de tentativas por chat: acima dele, nada é conferido no banco.
attemptLimit=attempts;const blockedBefore=confirms();await post(message('K7P2-QX9M'));
assert.equal(confirms(),blockedBefore);assert.match(replies.at(-1).text,/Muitas tentativas/);attemptLimit=Infinity;
linkError={message:'db down'};assert.equal((await post(message('/start '+token))).status,200);assert.match(replies.at(-1).text,/Não consegui concluir/);linkError=null;linkResult=null;
// /parar desativa o chat conectado; num chat sem vínculo só informa.
await post(message('/parar'));assert.deepEqual(rpcCalls.at(-1),['desvincular_telegram_chat',{p_chat_id:42}]);assert.match(replies.at(-1).text,/Avisos desativados/);
await post(message('/parar',{id:43,type:'private'}));assert.match(replies.at(-1).text,/não está conectado/);
console.log('PASS: webhook exige o segredo do Telegram, ignora grupos e mídia, conecta só com código válido, saúda quem já conectou, escapa o nome e desconecta com /parar.');

// Envio: chave própria do executor, HTML escapado, retentativas e desvínculo quando o chat é recusado.
const workerKey='test-worker-key-012345678901234567890123456789';
const job={id:'job-id',reserva_token:'lock-id',chat_id:987654321,protocolo:'QMD-2026-'+'A'.repeat(32),status:'em_analise',tipo:'status',observacao:'Equipe a caminho.'};
let authorized=true,claims=0,sends=0,finished=[],httpStatus=200,body={ok:true,result:{message_id:777}},networkError=false,jobs=[job];
const queue={rpc:async(name,args)=>{
  if(name==='autorizar_avisos_email')return{data:authorized&&args.p_chave===workerKey};
  if(name==='reservar_avisos_telegram'){claims++;return{data:jobs};}
  if(name==='finalizar_aviso_telegram'){finished.push(args);return{data:true};}
  throw Error(name);}};
const send=async(url,args)=>{
  sends++;assert.equal(url,`https://api.telegram.org/bot${BOT}/sendMessage`);
  const data=JSON.parse(args.body);assert.equal(data.chat_id,987654321);assert.equal(data.parse_mode,'HTML');assert.ok(data.text.includes(job.protocolo));
  assert.equal(data.link_preview_options.is_disabled,true);
  if(networkError)throw Error('network');
  return json(body,httpStatus);};
const handler=createTelegramHandler({admin:queue,botToken:BOT,transport:send,pause:async()=>{}});
const run=key=>handler(new Request('https://example.invalid',{method:'POST',headers:{'x-notification-key':key}}));
assert.equal((await run('')).status,401);assert.equal(sends,0);
authorized=false;assert.equal((await run(workerKey)).status,401);assert.equal(claims,0);authorized=true;
assert.equal((await createTelegramHandler({admin:queue,transport:send})(new Request('https://example.invalid',{method:'POST',headers:{'x-notification-key':workerKey}}))).status,503);assert.equal(claims,0);
const okResponse=await run(workerKey);assert.equal(okResponse.status,200);
assert.deepEqual(await okResponse.json(),{reservados:1,enviados:1,falhas:0});
assert.equal(finished.at(-1).p_provedor_id,'777');assert.equal(finished.at(-1).p_desvincular,false);
// Bot bloqueado / chat inexistente: não repete e desfaz o vínculo. 429 e 5xx repetem. Outros 4xx não.
httpStatus=403;body={ok:false,error_code:403,description:'Forbidden: bot was blocked by the user'};
await run(workerKey);assert.equal(finished.at(-1).p_desvincular,true);assert.equal(finished.at(-1).p_repetir,false);assert.equal(finished.at(-1).p_erro,'telegram_http_403');
httpStatus=400;body={ok:false,description:'Bad Request: chat not found'};await run(workerKey);assert.equal(finished.at(-1).p_desvincular,true);
body={ok:false,description:'Bad Request: message is too long'};await run(workerKey);assert.equal(finished.at(-1).p_desvincular,false);assert.equal(finished.at(-1).p_repetir,false);
httpStatus=429;body={ok:false,parameters:{retry_after:5}};await run(workerKey);assert.equal(finished.at(-1).p_repetir,true);assert.equal(finished.at(-1).p_desvincular,false);
httpStatus=502;body={ok:false};await run(workerKey);assert.equal(finished.at(-1).p_repetir,true);
networkError=true;await run(workerKey);assert.equal(finished.at(-1).p_erro,'falha_rede_ou_timeout');assert.equal(finished.at(-1).p_repetir,true);networkError=false;
// Resposta 200 sem message_id não conta como enviada.
httpStatus=200;body={ok:true,result:{}};assert.deepEqual(await (await run(workerKey)).json(),{reservados:1,enviados:0,falhas:1});
jobs=[];assert.deepEqual(await (await run(workerKey)).json(),{reservados:0,enviados:0,falhas:0});
console.log('PASS: executor do Telegram exige a chave própria, envia em HTML, repete só falhas transitórias e desfaz o vínculo quando o chat é recusado.');

// Mensagem: status com ícone e frase, observação em citação, protocolo copiável e botão só em https.
const msg=telegramMessage(job,'https://fireforcemt.com.br/qualquer?x=1#y');
assert.equal(msg.parse_mode,'HTML');assert.match(msg.text,/Sua denúncia teve uma atualização/);assert.match(msg.text,/🔎 <b>Em análise<\/b>/);
assert.match(msg.text,/A equipe está analisando/);assert.match(msg.text,/<blockquote>Equipe a caminho\.<\/blockquote>/);
assert.match(msg.text,/<code>QMD-2026-A{32}<\/code>/);assert.match(msg.text,/\/parar/);assert.match(msg.text,/193/);
assert.deepEqual(msg.reply_markup,{inline_keyboard:[[{text:'📋 Acompanhar no site',url:'https://fireforcemt.com.br/minhas-denuncias.html'}]]});
assert.equal(msg.text.includes('Minhas denúncias'),false);
// A observação da equipe nunca vira formatação nem link.
const evil=telegramMessage({...job,observacao:'<a href="https://mal.example">clique</a> & <b>'});
assert.equal(evil.text.includes('<a href'),false);assert.match(evil.text,/&lt;a href="https:\/\/mal\.example"&gt;clique&lt;\/a&gt; &amp; &lt;b&gt;/);
assert.equal(telegramMessage({...job,observacao:'x'.repeat(5000)}).text.match(/x{2,}/)[0].length,1000);
for(const empty of [undefined,null,'','   ',42])assert.doesNotMatch(telegramMessage({...job,observacao:empty}).text,/Observação da equipe/);
for(const bad of ['fireforcemt.com.br','http://fireforcemt.com.br','nao é url','']){const m=telegramMessage(job,bad);assert.equal(m.reply_markup,undefined);assert.match(m.text,/Minhas denúncias/);}
for(const status of ['encaminhada','resolvida','rejeitada'])assert.match(telegramMessage({...job,status}).text,{encaminhada:/🚒 <b>Em andamento/,resolvida:/✅ <b>Concluída/,rejeitada:/⚠️ <b>Inválida/}[status]);
assert.match(telegramMessage({...job,status:'desconhecido'}).text,/<b>Atualizada<\/b>/);
const first=telegramMessage({...job,tipo:'protocolo',status:'recebida',observacao:'PRIVATE-OBSERVATION'});
assert.match(first.text,/Denúncia registrada!/);assert.match(first.text,/Status: <b>Recebida<\/b>/);assert.equal(first.text.includes('PRIVATE-OBSERVATION'),false);
assert.equal(telegramMessage({...job,protocolo:'<b>QMD</b>'}).text.includes('<b>QMD'),false);
console.log('PASS: mensagem do Telegram mostra status com ícone e frase, observação escapada em citação, protocolo copiável e botão do site só em https.');
