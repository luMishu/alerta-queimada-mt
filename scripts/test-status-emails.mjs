import assert from 'node:assert/strict';
import {createEmailHandler} from '../supabase/functions/status-emails/handler.mjs';
import {emailPayload} from '../supabase/functions/status-emails/template.mjs';
const key='test-worker-key-012345678901234567890123456789';
const job={id:'job-id',reserva_token:'lock-id',destinatario:'destino@example.test',protocolo:'QMD-2026-'+'A'.repeat(32),status:'em_analise',observacao:'Equipe a caminho.'};
let authorized=true,claims=0,sends=0,finished=[],status=200,networkError=false;
const admin={rpc:async(name,args)=>{
  if(name==='autorizar_avisos_email')return{data:authorized&&args.p_chave===key};
  if(name==='reservar_avisos_email'){claims++;return{data:[job]};}
  if(name==='finalizar_aviso_email'){finished.push(args);return{data:true};}
  throw Error(name);
}};
const transport=async(url,args)=>{
  sends++;assert.equal(url,'https://api.resend.com/emails');assert.equal(args.headers['Idempotency-Key'],'status-denuncia/job-id');
  const data=JSON.parse(args.body);assert.deepEqual(data.to,[job.destinatario]);assert.equal(data.text.includes(job.protocolo),true);assert.equal(data.html.includes('Equipe a caminho.'),true);assert.match(data.text,/Observação da equipe: Equipe a caminho\./);
  if(networkError)throw Error('network');
  return new Response(JSON.stringify(status===200?{id:'provider-id'}:{message:'provider error'}),{status});
};
const handler=createEmailHandler({admin,apiKey:'TEST-ONLY-KEY',transport,pause:async()=>{}});
const request=token=>new Request('https://example.invalid',{method:'POST',headers:{'x-notification-key':token}});
assert.equal((await handler(request(''))).status,401);assert.equal(sends,0);
authorized=false;assert.equal((await handler(request(key))).status,401);assert.equal(claims,0);authorized=true;
const missing=createEmailHandler({admin,transport});assert.equal((await missing(request(key))).status,503);assert.equal(claims,0);
const okResponse=await handler(request(key));assert.equal(okResponse.status,200);assert.equal((await okResponse.text()).includes('Equipe a caminho'),false);assert.equal(finished.at(-1).p_provedor_id,'provider-id');
status=403;await handler(request(key));assert.equal(finished.at(-1).p_repetir,false);assert.equal(finished.at(-1).p_erro,'resend_http_403');
status=429;await handler(request(key));assert.equal(finished.at(-1).p_repetir,true);
networkError=true;await handler(request(key));assert.equal(finished.at(-1).p_erro,'falha_rede_ou_timeout');
const template=emailPayload({...job,protocolo:'<script>BAD</script>',observacao:'Linha 1\nLinha <b>2</b> & "aspas"'},'Teste <onboarding@resend.dev>','https://example.test');
assert.equal(template.html.includes('<script>'),false);assert.match(template.html,/https:\/\/example.test\/minhas-denuncias.html/);
assert.doesNotMatch(template.html,/Fire[ -]?Force/i);
assert.match(template.html,/ALERTA QUEIMADA \/ MATO GROSSO/);
// A observação é escapada (sem HTML da equipe), mantém quebras de linha e aparece só no aviso de status.
assert.match(template.html,/OBSERVAÇÃO DA EQUIPE/);assert.equal(template.html.includes('<b>2</b>'),false);assert.match(template.html,/Linha 1<br>Linha &lt;b&gt;2&lt;\/b&gt; &amp; &quot;aspas&quot;/);
const longNote=emailPayload({...job,observacao:'x'.repeat(5000)},'Teste');assert.equal((longNote.text.match(/x+/)||[''])[0].length,1000);
for(const empty of [undefined,null,'','   ',42])assert.doesNotMatch(emailPayload({...job,observacao:empty},'Teste').html,/OBSERVAÇÃO DA EQUIPE/);
console.log('PASS: executor exige chave própria, não envia sem configuração, usa idempotência, leva a observação (escapada) no aviso de status e trata falhas do provedor sem expor notas ou credenciais.');

const receipt=emailPayload({...job,tipo:'protocolo',status:'recebida',observacao:'PRIVATE-OBSERVATION'},'Teste <onboarding@resend.dev>');
assert.match(receipt.subject,/Protocolo da sua denúncia/);assert.match(receipt.html,/Denúncia registrada com sucesso/);
assert.match(receipt.text,/Status inicial: Recebida/);assert.ok(receipt.text.includes(job.protocolo));
assert.equal(receipt.html.includes('PRIVATE-OBSERVATION'),false);assert.equal(receipt.html.includes('localhost'),false);
assert.match(emailPayload(job,'Teste').subject,/Sua denúncia está em análise/);
// URL pública mal configurada não derruba o aviso: sai sem link; só https vira link.
for(const bad of ['fireforcemt.com.br','http://fireforcemt.com.br','nao é url'])assert.doesNotMatch(emailPayload(job,'Teste',bad).html,/Acompanhar denúncia/);
assert.match(emailPayload(job,'Teste','https://fireforcemt.com.br/qualquer?x=1#y').html,/href="https:\/\/fireforcemt\.com\.br\/minhas-denuncias\.html"/);
console.log('PASS: confirmação inicial contém protocolo e status inicial, sem dados livres; avisos anteriores preservados.');
