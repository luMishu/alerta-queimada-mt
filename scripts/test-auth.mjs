import { criarLoginProtegido } from '../supabase/functions/login-protegido/handler.mjs';
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source = file => fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const storage = new Map([['admin','{"perfil":"admin"}']]);
const user = { id:'test-id', email:'test@example.invalid', email_confirmed_at:'2026-10-24', user_metadata:{papel:'administrador'}, app_metadata:{} };
let session = {user}, otpError = null, logoutCalls=0, signupPayload, sessionError=null, userError=null,profileError=null;
let oauthPayload, trocaOAuth;
let signupResult={user:{id:"new-user",identities:[{provider:"email"}]},session:null};
const profile = { id:user.id,nome:'Teste Conta',ativo:true,papel:'cidadao',criado_em:'2026-10-24',nascimento:'2000-01-02' };
const client = { auth:{
  getSession:async()=>({data:{session},error:sessionError}), getUser:async()=>({data:{user},error:userError}),
  onAuthStateChange(){}, signOut:async()=>{session=null;logoutCalls++;return{};},
  signUp:async p=>{signupPayload=p;return{data:signupResult};},
  signInWithOAuth:async options=>{oauthPayload=options;return{error:null};},
  exchangeCodeForSession:async code=>{
    trocaOAuth=code;
    return code==='codigo-valido'?{data:{user}}:{error:Error('Código inválido')};
  },
  verifyOtp:async()=>({data:{user},error:otpError}),
}, from:()=>({select:()=>({eq:()=>({single:async()=>({data:profile,error:profileError})})})}) };
let transporte;
const context={ URL, window:{AQ:{},FIRE_FORCE_SUPABASE:{url:'https://example.invalid',publishableKey:'public'},supabase:{createClient:(_url,_key,options)=>{transporte=options.global.fetch;return client;}},fetch:async url=>url,dispatchEvent(){}}, localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}, CustomEvent:class{},location:{origin:'https://example.invalid',pathname:'/login.html'}};
vm.runInNewContext(source('auth-client.js'),context);
const auth=context.window.AQ.auth;
assert.equal(await transporte('https://example.invalid/auth/v1/token?grant_type=password'),'https://example.invalid/functions/v1/login-protegido');
assert.equal(await transporte('https://example.invalid/auth/v1/token?grant_type=refresh_token'),'https://example.invalid/auth/v1/token?grant_type=refresh_token');
assert.match(auth.message({code:'form_validation',message:'As senhas não conferem.'}),/As senhas não conferem/);
assert.match(auth.message({code:'weak_password'}),/8 caracteres/);
assert.equal(storage.has('admin'),false);
assert.equal((await auth.refresh()).perfil,'cidadao');
const dataConfirmacao = user.email_confirmed_at;
user.email_confirmed_at = null;
await assert.rejects(auth.refresh(), /Confirme seu e-mail antes de acessar/);
user.email_confirmed_at = dataConfirmacao;

otpError=Error('Token has expired'); await assert.rejects(auth.verifySignup('test@example.invalid','000000'),/expired/);
profile.ativo=false; await assert.rejects(auth.refresh(),/desativada/); assert.ok(logoutCalls>0); profile.ativo=true;
profile.papel='administrador';
session={user};
await assert.rejects(auth.refresh(),/Perfil de acesso inválido/);
profile.papel='cidadao';
const cadastro={nome:'Teste Conta',cpf:'',nascimento:'',telefone:'',genero:'',endereco:{cep:'',cidade:'',uf:''},notifEmail:false};
await auth.signup(user.email,'NotSavedPassword!',cadastro);
assert.equal(signupPayload.options.data.papel,undefined);
signupResult={user:{id:'resposta-mascarada',identities:[]},session:null};
await assert.rejects(auth.signup(user.email,'NotSavedPassword!',cadastro),e=>e.code==='email_exists');
assert.match(auth.message({code:'email_exists'}),/Este e-mail já tem cadastro/);
assert.match(auth.message({code:'23505',message:'perfis_telefone_unico'}),/telefone já está cadastrado/);
console.log('PASS: a resposta mascarada do Supabase para e-mail existente não avança a confirmação.');

assert.equal([...storage.values()].some(v=>v.includes('NotSavedPassword!')),false);
sessionError={code:'refresh_token_not_found'};
assert.equal(await auth.refresh(),null); assert.equal(storage.size,0);
sessionError=null;session={user};userError={code:'user_not_found',status:404};
assert.equal(await auth.refresh(),null); assert.equal(storage.size,0);
userError=null;
session={user};profileError={code:'PGRST116'};
assert.equal(await auth.refresh(),null);assert.equal(storage.size,0);profileError=null;
session={user};
await auth.signInWithGoogle();
assert.equal(oauthPayload.provider,'google');
assert.equal(oauthPayload.options.redirectTo,'https://example.invalid/login.html');
assert.equal((await auth.completeOAuth('codigo-valido')).perfil,'cidadao');
assert.equal(trocaOAuth,'codigo-valido');
await assert.rejects(auth.completeOAuth('codigo-invalido'),e=>e.code==='oauth_failed');
console.log('PASS: Google redireciona para o endereço autorizado e exige código válido para concluir o login.');
console.log('PASS: sessão de conta excluída é removida sem bloquear um novo cadastro.');
console.log('PASS: cache forjado rejeitado, papel seguro, código inválido rejeitado e conta inativa bloqueada.');
const dom = new JSDOM(source('entrar.html'),{url:'https://example.invalid/login.html',runScripts:'outside-only'});
const w=dom.window; w.lucide={createIcons(){}}; w.eval(source('account-utils.js'));w.eval(source('dados/municipios.js'));w.eval(source('js/municipios.js'));
let release, sent=0;
w.AQ.authReady=Promise.resolve(null);
w.AQ.auth={message:auth.message,signup:async()=>{sent++;await new Promise(r=>release=r);throw Error('SMTP indisponível');},resendSignup:async()=>{}};
w.eval(source('login.js')); await flush();
assert.equal(w.document.querySelector('#forgotPassLink').getAttribute('href'),'recuperar-senha.html');
assert.doesNotMatch(w.document.getElementById('loginForm').textContent,/Já criei a conta/);
assert.ok(w.document.getElementById('reenviarCodigo'));

const $=id=>w.document.getElementById(id);
$('loginEmail').value='bombeiro@example.invalid';
$('loginPass').value='SenhaDeTeste';
for (const [codigo,oculto] of [['login_bloqueado',false],['login_limite_rede',true]]) {
  w.AQ.auth.login=async()=>{throw Object.assign(new Error(codigo),{code:codigo});};
  $('loginForm').dispatchEvent(new w.Event('submit',{cancelable:true}));
  await flush();
  assert.equal($('recuperarLoginBloqueado').hidden,oculto);
}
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
w.fetch=async url=>{
  assert.match(url,/viacep\.com\.br\/ws\/01001000\/json/);
  return {ok:true,json:async()=>({cep:'01001-000',localidade:'São Paulo',uf:'SP',ibge:'3550308'})};
};
w.eval(source('js/cep-cadastro.js'));
$('signupCep').value='01001-000';
$('signupCep').dispatchEvent(new w.Event('change'));
await new Promise(resolve=>setTimeout(resolve,80));
assert.equal($('signupUf').value,'SP');
assert.equal($('signupCity').value,'São Paulo');
$('signupUf').value='MT';
$('signupUf').dispatchEvent(new w.Event('change'));
$('signupCity').value='Cuiabá';
assert.equal(w.AQ.municipio($('signupCity').value,$('signupUf').value).id,'5103403');
console.log('PASS: CEP preenche município e UF oficiais e permite correção manual.');
dom.window.close();
console.log('PASS: cadastro espera o servidor, mostra falha SMTP, permite nova tentativa e não duplica envios.');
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


for (const [perfil, destino] of [['admin', 'painel-admin.html'], ['bombeiro', 'painel-bombeiro.html'], ['cidadao', null], [null, null]]) {
  for (const pagina of ['', 'index.html', 'denuncia', 'acompanhar.html', ...(destino ? ['painel-admin', 'painel-bombeiro.html'] : [])]) {
    const dataset = {};
    let redirecionamento;
    const AQ = { auth: { refresh: async () => perfil ? { perfil } : null } };
    vm.runInNewContext(source('session-guard.js'), {
      AQ, navigator: { onLine: true }, setInterval() {}, document: { documentElement: { dataset }, addEventListener() {} },
      location: { pathname: '/' + pagina, replace: endereco => { redirecionamento = endereco; } }
    });
    const destinoEsperado = perfil === 'cidadao' && pagina === 'acompanhar.html' ? 'minhas-denuncias.html' : destino;
    const deveRedirecionar = Boolean(destinoEsperado && pagina.replace(/\.html$/, '') !== destinoEsperado.replace(/\.html$/, ''));
    if (deveRedirecionar) {
      await assert.rejects(AQ.authReady, erro => erro.code === 'painel_do_perfil');
      assert.equal(redirecionamento, destinoEsperado);
    } else {
      await AQ.authReady;
      assert.equal(redirecionamento, undefined);
    }
    assert.equal(dataset.podeDenunciar, String(!destino));
  }
}
console.log('PASS: cidadão e visitante acessam o início e a denúncia; bombeiro e administrador retornam ao respectivo painel.');

for (const contaOperacional of [false, true]) {
  const dataset = {};
  const AQ = { auth: { refresh: async () => assert.fail('Consulta online em modo offline') } };
  vm.runInNewContext(source('session-guard.js'), {
    AQ, navigator: { onLine: false },
    localStorage: { getItem: chave => contaOperacional && chave === 'operador' ? '{}' : null },
    document: { documentElement: { dataset } },
    location: { pathname: '/denuncia.html' }
  });
  if (contaOperacional) await assert.rejects(AQ.authReady, /painel da sua conta/);
  else {
    assert.equal(await AQ.authReady, null);
    assert.equal(dataset.podeDenunciar, 'true');
  }
}
console.log('PASS: o formulário offline funciona sem consulta de sessão e bloqueia perfil operacional conhecido.');

const resultadosLogin = [];
const bloqueios = new Map();
const cotasPorRede = new Map();
let respostaAuth = () => Response.json({error_code:'invalid_credentials'},{status:400});
let chamadasAuth = 0;
const loginProtegido = criarLoginProtegido({
  admin:{async rpc(nome,args) {
    assert.equal(Object.hasOwn(args,'password'),false);
    if (nome==='reservar_login_protegido') return {data:(bloqueios.get(args.p_chave) || 0)<5};
    if (nome==='concluir_login_com_tentativas') {
      resultadosLogin.push(args.p_resultado);
      if (args.p_resultado==='falha') bloqueios.set(args.p_chave,(bloqueios.get(args.p_chave) || 0)+1);
      return {data:args.p_resultado==='falha' ? 5-bloqueios.get(args.p_chave) : null};
    }
    if (nome==='consumir_limite_denuncias') {
      const quantidade = (cotasPorRede.get(args.p_chave) || 0)+1;
      cotasPorRede.set(args.p_chave,quantidade);
      return {data:quantidade<=40};
    }
    return {data:true};
  }},
  url:'https://example.invalid',chavePublica:'publica',segredo:'chave-teste',
  origens:['https://site.example.invalid'],
  consultar:async (url,opcoes) => {
    chamadasAuth++;
    assert.match(url,/grant_type=password$/);
    assert.equal(opcoes.headers['x-supabase-api-version'],'2024-01-01');
    return respostaAuth(JSON.parse(opcoes.body).email);
  }
});
const origemSite = 'https://site.example.invalid';
const destinoLogin = 'https://example.invalid/functions/v1/login-protegido';
const preflight = await loginProtegido(new Request(destinoLogin,{
  method:'OPTIONS',
  headers:{origin:origemSite,'access-control-request-method':'POST',
    'access-control-request-headers':'apikey,authorization,content-type,x-client-info,x-supabase-api-version'}
}));
assert.equal(preflight.status,204);
assert.equal(preflight.headers.get('access-control-allow-origin'),origemSite);
assert.match(preflight.headers.get('access-control-allow-headers'),/x-supabase-api-version/);

const requisicaoLogin = (email='Bombeiro@example.invalid', ip='192.0.2.1') => new Request(destinoLogin,{
  method:'POST',
  headers:{origin:origemSite,'x-forwarded-for':ip},
  body:JSON.stringify({email,password:'senha-teste'})
});
for (let i=0; i<5; i++) {
  const falha = await loginProtegido(requisicaoLogin('Bombeiro@example.invalid', '192.0.2.' + (i+1)));
  assert.equal(falha.status,i<4?400:429);
  assert.equal((await falha.json()).error_code,['invalid_credentials','invalid_credentials','login_restam_duas','login_resta_uma','login_bloqueado'][i]);
}
assert.deepEqual(resultadosLogin,Array(5).fill('falha'));
for (let i=0; i<45; i++) {
  const bloqueado = await loginProtegido(requisicaoLogin());
  assert.equal(bloqueado.status,429);
  assert.equal((await bloqueado.json()).error_code,'login_bloqueado');
}
assert.equal(chamadasAuth,5);
assert.equal(cotasPorRede.size,5);
assert.equal([...cotasPorRede.values()].reduce((a,b)=>a+b,0),5);
respostaAuth=email=> {
  assert.equal(email,'admin@example.invalid');
  return Response.json({access_token:'token',refresh_token:'renovacao'});
};
const contaBloqueadaOutraRede = await loginProtegido(requisicaoLogin('BOMBEIRO@example.invalid','192.0.2.90'));
assert.equal(contaBloqueadaOutraRede.status,429);
assert.equal((await contaBloqueadaOutraRede.json()).error_code,'login_bloqueado');
assert.equal(chamadasAuth,5);
const adminLogin = await loginProtegido(requisicaoLogin('Admin@example.invalid'));
assert.equal(adminLogin.status,200);
assert.equal((await adminLogin.json()).access_token,'token');
assert.equal(resultadosLogin.at(-1),'sucesso');
respostaAuth=()=>Response.json({code:'over_request_rate_limit'},{status:429});
const limiteProvedor = await loginProtegido(requisicaoLogin('Admin@example.invalid'));
assert.equal((await limiteProvedor.json()).error_code,'login_limite_provedor');
assert.equal(resultadosLogin.at(-1),'outro');
console.log('PASS: CORS do SDK, bloqueio do bombeiro mesmo com mudança de IP e administrador livre na mesma rede e limite do provedor identificado.');

const alertaPersistente = {id:1,falhas:5,criado_em:'2026-11-29T15:00:00Z'};
for (let entrada=0; entrada<2; entrada++) {
  const painel = new JSDOM('<main></main>',{url:'https://example.invalid/painel-bombeiro.html',runScripts:'outside-only'});
  try {
    painel.window.AQ = {
      authReady:Promise.resolve(),
      auth:{current:{id:'bombeiro-teste',perfil:'bombeiro'},client:{rpc:async (nome,args)=>{
        assert.equal(nome,'meu_alerta_login');
        assert.equal(args,undefined);
        return {data:alertaPersistente};
      }}}
    };
    painel.window.eval(source('user-menu.js'));
    await new Promise(resolve=>setTimeout(resolve,35));
    const alerta = painel.window.document.querySelector('.alerta-seguranca-login');
    assert.match(alerta?.textContent,/5 tentativas recentes/);
    alerta.querySelector('button:last-child').click();
    assert.equal(painel.window.document.querySelector('.alerta-seguranca-login'),null);
  } finally { painel.window.close(); }
}
console.log('PASS: ocultar o aviso não impede que ele apareça na próxima entrada.');

// Sem reserva: o login diz quanto falta do bloqueio (com a saída por "Esqueci minha senha")
// ou que só há outra tentativa em andamento, em vez de "Aguarde" para tudo.
{
  let situacao;
  const login = criarLoginProtegido({
    admin:{async rpc(nome){
      if (nome==='reservar_login_protegido') return {data:false};
      if (nome==='situacao_login_protegido') return {data:situacao};
      return {data:true};
    }},
    url:'https://example.invalid',chavePublica:'publica',segredo:'chave-teste',
    origens:['https://site.example.invalid'],consultar:async()=>{throw Error('não deveria consultar o Auth');}
  });
  const tentar = () => login(new Request('https://example.invalid/functions/v1/login-protegido',{
    method:'POST',headers:{origin:'https://site.example.invalid','x-forwarded-for':'192.0.2.7'},
    body:JSON.stringify({email:'pessoa@example.invalid',password:'senha'})
  }));
  situacao={bloqueado_ate:new Date(Date.now()+29.5*60000).toISOString(),em_andamento:false};
  let resposta=await tentar(),corpo=await resposta.json();
  assert.equal(resposta.status,429);assert.equal(corpo.error_code,'login_bloqueado');assert.equal(corpo.minutos,30);
  assert.match(corpo.msg,/Tente de novo em 30 min ou use "Esqueci minha senha"/);
  situacao={bloqueado_ate:null,em_andamento:true};
  resposta=await tentar();corpo=await resposta.json();
  assert.equal(resposta.status,429);assert.equal(corpo.error_code,'login_em_andamento');assert.match(corpo.msg,/em andamento/);
  situacao=null;
  corpo=await (await tentar()).json();
  assert.equal(corpo.error_code,'login_bloqueado');assert.match(corpo.msg,/mais tarde ou use "Esqueci minha senha"/);
  // O site mostra a mensagem do servidor (com o tempo) e explica CPF ou telefone repetidos no cadastro.
  const aw=new JSDOM('<body></body>',{url:'https://example.invalid/',runScripts:'outside-only'}).window;
  aw.FIRE_FORCE_SUPABASE={url:'https://example.invalid',publishableKey:'x'};aw.supabase={createClient:()=>({auth:{onAuthStateChange(){}}})};
  aw.eval(fs.readFileSync(new URL('../frontend/auth-client.js',import.meta.url),'utf8'));
  assert.match(aw.AQ.auth.message({code:'login_bloqueado',message:'Muitas tentativas com este e-mail. Tente de novo em 12 min ou use "Esqueci minha senha" para criar uma nova senha e entrar na hora.'}),/12 min/);
  assert.match(aw.AQ.auth.message({code:'login_bloqueado',message:'outra coisa'}),/Esqueci minha senha/);
  assert.match(aw.AQ.auth.message({code:'login_em_andamento'}),/em andamento/);
  assert.match(aw.AQ.auth.message({code:'unexpected_failure',message:'Database error saving new user'}),/CPF ou o telefone/);
  aw.close();
}
console.log('PASS: login bloqueado informa o tempo e a saída pela nova senha; tentativa em andamento e CPF repetido têm mensagem própria.');
