import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source = file => fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
// Cliente: sessões do protótipo não são aceitas; papel editável não eleva acesso.
const storage = new Map([['admin','{"perfil":"admin"}']]);
const user = { id:'test-id', email:'test@example.invalid', email_confirmed_at:'2026-10-24', user_metadata:{papel:'administrador'}, app_metadata:{} };
let session = {user}, rpcCalls=[], oauthCalls=[], exchangeError=null, otpError = null, logoutCalls=0, signupPayload, sessionError=null, userError=null,profileError=null;
const googleUser = { id:'google-id', email:'maria@example.invalid', email_confirmed_at:'2026-11-06', user_metadata:{full_name:'Maria Google'}, app_metadata:{provider:'google',papel:'administrador'} };
const profile = { id:user.id,nome:'Teste Conta',ativo:true,papel:'administrador',criado_em:'2026-10-24',nascimento:'2000-01-02' };
const client = { auth:{
  getSession:async()=>({data:{session},error:sessionError}), getUser:async()=>({data:{user},error:userError}),
  onAuthStateChange(){}, signOut:async()=>{session=null;logoutCalls++;return{};},
  signUp:async p=>{signupPayload=p;return{data:{session:null}};},
  verifyOtp:async()=>({data:{user},error:otpError}),
  signInWithOAuth:async p=>{oauthCalls.push(p);return{error:null};},
  exchangeCodeForSession:async code=>({data:exchangeError?null:{user:googleUser,session:{}},error:exchangeError}),
}, rpc:async(name)=>{rpcCalls.push(name);return{data:name==='gerar_vinculo_telegram'?'K7P2-QX9M':name==='status_telegram'?{vinculado:true,avisos:true}:null,error:null};},
from:()=>({select:()=>({eq:()=>({single:async()=>({data:profile,error:profileError})})})}) };
const context={ window:{AQ:{},FIRE_FORCE_SUPABASE:{url:'https://example.invalid',publishableKey:'public'},supabase:{createClient:()=>client},dispatchEvent(){}}, localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}, CustomEvent:class{},location:{pathname:'/login.html'}};
vm.runInNewContext(source('auth-client.js'),context);
const auth=context.window.AQ.auth;
assert.match(auth.message({code:'form_validation',message:'As senhas não conferem.'}),/As senhas não conferem/);
assert.match(auth.message({code:'weak_password'}),/8 caracteres/);
assert.equal(storage.has('admin'),false);
assert.equal((await auth.refresh()).perfil,'cidadao');
otpError=Error('Token has expired'); await assert.rejects(auth.verifySignup('test@example.invalid','000000'),/expired/);
profile.ativo=false; await assert.rejects(auth.refresh(),/desativada/); assert.ok(logoutCalls>0); profile.ativo=true;
await auth.signup(user.email,'NotSavedPassword!',{nome:'Teste Conta',cpf:'',nascimento:'',telefone:'',genero:'',endereco:{cep:'',cidade:'',uf:''},notifEmail:false});
assert.equal(signupPayload.options.data.papel,undefined);
assert.equal([...storage.values()].some(v=>v.includes('NotSavedPassword!')),false);
sessionError={code:'refresh_token_not_found'};
assert.equal(await auth.refresh(),null); assert.equal(storage.size,0);
sessionError=null;session={user};userError={code:'user_not_found',status:404};
assert.equal(await auth.refresh(),null); assert.equal(storage.size,0);
userError=null;
session={user};profileError={code:'PGRST116'};
assert.equal(await auth.refresh(),null);assert.equal(storage.size,0);profileError=null;
// Google: provedor e retorno corretos; conta confirmada pelo Google entra como cidadão; falha na troca não cria sessão.
await auth.signInWithGoogle();
assert.equal(oauthCalls[0].provider,'google');assert.match(oauthCalls[0].options.redirectTo,/\/login\.html$/);
session={user:googleUser};
assert.equal((await auth.completeOAuth('codigo-unico')).id,'google-id');
exchangeError={code:'bad_code_verifier',message:'invalid flow state'};
await assert.rejects(auth.completeOAuth('codigo-usado'),e=>e.code==='oauth_failed');
exchangeError=null;session={user};
assert.match(auth.message({code:'oauth_cancelled'}),/cancelado/);
assert.match(auth.message({code:'validation_failed',message:'Unsupported provider: provider is not enabled'}),/Google ainda não está habilitado/);
console.log('PASS: login com Google usa PKCE, volta para login.html e rejeita código inválido.');
// Telegram: sem bot configurado nada é gerado; com bot, o link leva só o código de uso único.
assert.equal(auth.telegramAvailable(),false);
await assert.rejects(auth.telegramLink(),e=>e.code==='telegram_unavailable');assert.equal(rpcCalls.includes('gerar_vinculo_telegram'),false);
assert.match(auth.message({code:'telegram_unavailable'}),/Telegram ainda não está disponível/);
context.window.FIRE_FORCE_SUPABASE.telegramBot='AlertaQueimadaBot';assert.equal(auth.telegramAvailable(),true);
assert.deepEqual(JSON.parse(JSON.stringify(await auth.telegramLink())),{code:'K7P2-QX9M',app:'tg://resolve?domain=AlertaQueimadaBot&start=K7P2-QX9M',web:'https://t.me/AlertaQueimadaBot?start=K7P2-QX9M',webApp:'https://web.telegram.org/k/#?tgaddr='+encodeURIComponent('tg://resolve?domain=AlertaQueimadaBot&start=K7P2-QX9M')});
assert.deepEqual(await auth.telegramStatus(),{vinculado:true,avisos:true});
assert.deepEqual(rpcCalls.slice(-2),['gerar_vinculo_telegram','status_telegram']);assert.equal(auth.telegramUnlink,undefined);
for(const bad of ['bot','1abc_bot','com espaço','a/b','x'.repeat(40)]){context.window.FIRE_FORCE_SUPABASE.telegramBot=bad;assert.equal(auth.telegramAvailable(),false);}
context.window.FIRE_FORCE_SUPABASE.telegramBot='';
console.log('PASS: conexão com o Telegram só abre com usuário de bot válido e usa as funções do servidor, sem expor o chat.');
console.log('PASS: sessão de conta excluída é removida sem bloquear um novo cadastro.');
console.log('PASS: cache forjado rejeitado, papel seguro, código inválido rejeitado e conta inativa bloqueada.');
// Formulário: não avança se o servidor rejeitar o envio, e bloqueia cliques duplicados.
const dom = new JSDOM(source('login.html'),{url:'https://example.invalid/login.html',runScripts:'outside-only'});
const w=dom.window; w.lucide={createIcons(){}}; w.eval(source('account-utils.js'));
let release, sent=0;
w.AQ.authReady=Promise.resolve(null);
w.AQ.auth={message:auth.message,signup:async()=>{sent++;await new Promise(r=>release=r);throw Error('SMTP indisponível');},resendSignup:async()=>{}};
w.eval(source('login.js')); await flush();
const $=id=>w.document.getElementById(id);
for(const [id,value] of Object.entries({signupName:'Conta de Teste',signupCpf:'52998224725',signupBirth:'02/01/2000',signupCity:'Cuiabá',signupEmail:'test@example.invalid',signupPass:'TestePassword123!',signupPass2:'TestePassword123!'}))$(id).value=value;
$('signupTerms').checked=true; $('signupNext').click(); assert.equal(w.document.querySelector('.step-pane.active').dataset.step,'2');
$('signupPass').value='Curta1!'; $('signupPass2').value='Curta1!';
$('signupSendCode').click(); await flush();
assert.match($('toast').textContent,/pelo menos 8 caracteres/);assert.equal(sent,0);
assert.equal(w.document.querySelector('.step-pane.active').dataset.step,'2');
$('signupPass').value='Teste12!'; $('signupPass2').value='Teste12!';
$('signupSendCode').click(); await flush(); $('signupSendCode').click(); assert.equal(sent,1);
release(); await flush(); assert.equal(w.document.querySelector('.step-pane.active').dataset.step,'2');
assert.match($('toast').textContent,/SMTP/); assert.equal($('signupSendCode').disabled,false);
assert.equal(w.document.querySelector('.demo-card'),null);assert.equal(w.document.querySelector('#verifyOptionSms'),null);
// Botão do Google chama o cliente; retorno com ?code= conclui o login e ?error= não quebra a página.
const gdom = new JSDOM(source('login.html'),{url:'https://example.invalid/login.html?redirect=denuncia',runScripts:'outside-only'});
const gw=gdom.window; gw.lucide={createIcons(){}}; gw.eval(source('account-utils.js'));
let googleStarts=0; gw.AQ.authReady=Promise.resolve(null);
gw.AQ.auth={message:auth.message,signInWithGoogle:async()=>{googleStarts++;}};
gw.eval(source('login.js')); await flush();
gw.document.getElementById('googleBtn').click(); await flush();
assert.equal(googleStarts,1);assert.equal(gw.sessionStorage.getItem('aq_login_redirect'),'denuncia');
gdom.window.close();
const edom = new JSDOM(source('login.html'),{url:'https://example.invalid/login.html?error=access_denied',runScripts:'outside-only'});
const ew=edom.window; ew.lucide={createIcons(){}}; ew.eval(source('account-utils.js'));
ew.AQ.authReady=Promise.resolve(null); ew.AQ.auth={message:auth.message};
ew.eval(source('login.js')); await flush();
assert.match(ew.document.getElementById('toast').textContent,/cancelado/);assert.equal(ew.location.search,'');
edom.window.close();
dom.window.close();
console.log('PASS: cadastro espera o servidor, mostra falha SMTP, permite nova tentativa e não duplica envios.');
// Recuperação: mensagem genérica evita revelar quais e-mails possuem conta.
const recovery = new JSDOM(source('recuperar-senha.html'),{url:'https://example.invalid/recuperar-senha.html',runScripts:'outside-only'});
const rw=recovery.window;rw.lucide={createIcons(){}};rw.eval(source('account-utils.js'));
let recoveryCalls=0;rw.AQ.authReady=Promise.resolve(null);rw.AQ.auth={message:auth.message,requestRecovery:async()=>{recoveryCalls++;},verifyRecovery:async()=>{throw {code:'otp_expired',message:'Token has expired'};}};
rw.eval(source('recuperar-senha.js'));
rw.document.getElementById('recEmail').value='invalido';rw.document.getElementById('btnEnviarCodigo').click();await flush();
assert.match(rw.document.getElementById('toast').textContent,/Informe um e-mail válido/);assert.equal(recoveryCalls,0);
rw.document.getElementById('recEmail').value='test@example.invalid';rw.document.getElementById('btnEnviarCodigo').click();await flush();
assert.equal(recoveryCalls,1);assert.match(rw.document.getElementById('toast').textContent,/Se o e-mail estiver cadastrado/);
rw.document.getElementById('recCode').value='123';rw.document.getElementById('btnVerificarCodigo').click();await flush();
assert.match(rw.document.getElementById('toast').textContent,/Digite os 6 dígitos/);
rw.document.getElementById('recCode').value='000000';rw.document.getElementById('btnVerificarCodigo').click();await flush();
assert.equal(rw.document.getElementById('stepNewPassForm').classList.contains('active'),false);
let resets=0;
rw.AQ.auth.verifyRecovery=async()=>{};
rw.AQ.auth.resetPassword=async password=>{assert.equal(password,'Teste12!');resets++;throw {code:'same_password',message:'same password'};};
rw.document.getElementById('btnVerificarCodigo').click();await flush();
const submitRecovery=async()=>{rw.document.getElementById('stepNewPassForm').dispatchEvent(new rw.Event('submit',{cancelable:true}));await flush();};
rw.document.getElementById('recNewPass').value='Curta1!';rw.document.getElementById('recNewPass2').value='Curta1!';
await submitRecovery();assert.match(rw.document.getElementById('toast').textContent,/pelo menos 8 caracteres/);assert.equal(resets,0);
rw.document.getElementById('recNewPass').value='Teste12!';rw.document.getElementById('recNewPass2').value='Outra12!';
await submitRecovery();assert.match(rw.document.getElementById('toast').textContent,/senhas não conferem/);assert.equal(resets,0);
rw.document.getElementById('recNewPass2').value='Teste12!';await submitRecovery();assert.equal(resets,1);
recovery.window.close();console.log('PASS: recuperação preserva privacidade e não permite trocar senha com código inválido.');
