/* Senhas e códigos são validados exclusivamente pelo Supabase Auth. */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const validationError = message => Object.assign(new Error(message), { code: 'form_validation' });
  const value = id => $(id).value.trim();
  const toast = message => { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(window.toastTimer); window.toastTimer = setTimeout(() => $('toast').classList.remove('show'), 6000); };
  let step = 1, pendingEmail = '', pendingSignature = '', nextSend = 0, busy = false;
  function go(n) {
    step = n;
    document.querySelectorAll('#signupForm .step-pane').forEach(p => p.classList.toggle('active', +p.dataset.step === n));
    document.querySelectorAll('#signupSteps .step-dot').forEach(p => { p.classList.toggle('active', +p.dataset.step === n); p.classList.toggle('done', +p.dataset.step < n); });
  }
  function tab(name) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    $('loginForm').classList.toggle('active', name === 'login'); $('signupForm').classList.toggle('active', name === 'signup');
    $('authTitle').textContent = name === 'login' ? 'Bem-vindo de volta' : 'Criar conta';
    $('authSubtitle').textContent = name === 'login' ? 'Entre para acompanhar suas denúncias.' : 'Confirme seu e-mail para ativar a conta.';
    $('loginErrorBanner').classList.remove('visible');
  }
  // O Google devolve o usuário sem a query original: guardar a intenção só nesta aba.
  const redirectKey = 'aq_login_redirect';
  function wantsReport() {
    if (new URLSearchParams(location.search).get('redirect') === 'denuncia') return true;
    try { return sessionStorage.getItem(redirectKey) === 'denuncia'; } catch (_) { return false; }
  }
  function destination(profile) {
    if (wantsReport()) { try { sessionStorage.removeItem(redirectKey); } catch (_) {} return 'denuncia.html'; }
    return profile.perfil === 'admin' ? 'painel-admin.html' : profile.perfil === 'bombeiro' ? 'painel-bombeiro.html' : 'minhas-denuncias.html';
  }
  const controls = '#loginForm button, #signupForm button, #googleBtn';
  async function run(action) {
    if (busy) return;
    busy = true;
    document.querySelectorAll(controls).forEach(b => b.disabled = true);
    try { await AQ.authReady; await action(); }
    catch (error) {
      const message = AQ.auth.message(error);
      toast(message);
      // Erro do servidor (e-mail já cadastrado, código errado...) também aparece dentro do formulário.
      if (error?.code !== 'form_validation') showServerError(message);
    }
    finally { busy = false; document.querySelectorAll(controls).forEach(b => b.disabled = false); updateTimer(); }
  }
  $('googleBtn').onclick = () => run(async () => {
    try { if (wantsReport()) sessionStorage.setItem(redirectKey, 'denuncia'); } catch (_) {}
    await AQ.auth.signInWithGoogle();
  });
  document.querySelectorAll('.auth-tab').forEach(t => t.addEventListener('click', () => tab(t.dataset.tab)));
  $('switchToLogin')?.addEventListener('click', e => { e.preventDefault(); tab('login'); });
  $('menuBtn').onclick = () => { const open = $('mainNav').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', String(open)); };
  $('bannerClose').onclick = () => $('sessionEndedBanner').classList.remove('visible');
  document.querySelectorAll('.toggle-pass').forEach(b => b.onclick = () => { const input = $(b.dataset.target); input.type = input.type === 'password' ? 'text' : 'password'; });
  const uf = $('signupUf'); uf.innerHTML = AQ.UFS.map(v => `<option${v === 'MT' ? ' selected' : ''}>${v}</option>`).join('');
  AQ.prefillCidades?.(uf, $('signupCity'));
  [['signupCpf', AQ.maskCPF], ['signupBirth', AQ.maskDate], ['signupPhone', AQ.maskPhone], ['signupCep', AQ.maskCEP]].forEach(([id, mask]) => AQ.bindMask($(id), mask));
  $('phoneReq').hidden = true; $('signupPhoneHint').style.display = 'flex';
  $('signupPass').oninput = () => { const r = AQ.passwordStrength($('signupPass').value); $('signupStrength').className = 'strength ' + r.cls; $('signupStrength').querySelector('.lbl').textContent = r.label; };
  /* Validação com pendências explicadas: cada campo com problema ganha a própria mensagem,
     a lista acima dos botões mostra tudo o que falta (com link até o campo) e os avisos
     somem conforme a pessoa corrige. */
  const LABELS = { loginEmail: 'E-mail', loginPass: 'Senha', signupName: 'Nome completo', signupCpf: 'CPF', signupBirth: 'Data de nascimento',
    signupPhone: 'Celular', signupCep: 'CEP', signupCity: 'Cidade', signupUf: 'Estado', signupEmail: 'E-mail', signupPass: 'Senha',
    signupPass2: 'Confirmar senha', signupTerms: 'Termos', signupCode: 'Código' };
  const STEP_IDS = { login: ['loginEmail', 'loginPass'], 1: ['signupName', 'signupCpf', 'signupBirth', 'signupPhone', 'signupCep', 'signupCity', 'signupUf'],
    2: ['signupEmail', 'signupPass', 'signupPass2', 'signupTerms'], 3: ['signupCode'] };
  function problemsFor(scope) {
    const p = {}, v = value;
    if (scope === 'login') {
      if (!v('loginEmail')) p.loginEmail = 'Informe seu e-mail.'; else if (!AQ.isValidEmail(v('loginEmail'))) p.loginEmail = 'E-mail inválido. Confira o @ e o domínio (ex.: nome@gmail.com).';
      if (!$('loginPass').value) p.loginPass = 'Informe sua senha.';
    } else if (scope === 1) {
      if (!v('signupName')) p.signupName = 'Informe seu nome completo.'; else if (v('signupName').split(/\s+/).length < 2) p.signupName = 'Informe nome e sobrenome.';
      if (!v('signupCpf')) p.signupCpf = 'Informe seu CPF.'; else if (!AQ.isValidCPF(v('signupCpf'))) p.signupCpf = 'CPF inválido. Confira os 11 números.';
      const birth = AQ.parseBirthDate(v('signupBirth'));
      if (!v('signupBirth')) p.signupBirth = 'Informe sua data de nascimento (dd/mm/aaaa).';
      else if (!birth.ok) p.signupBirth = 'Data inválida. Use o formato dd/mm/aaaa.';
      else if (birth.idade < AQ.MIN_AGE) p.signupBirth = 'É preciso ter ' + AQ.MIN_AGE + ' anos ou mais para criar conta. Você ainda pode denunciar sem conta.';
      if (v('signupPhone') && !AQ.isValidPhone(v('signupPhone'))) p.signupPhone = 'Celular inválido. Use DDD + número, ou deixe em branco.';
      if (v('signupCep') && !AQ.isValidCEP(v('signupCep'))) p.signupCep = 'O CEP tem 8 números. Corrija ou deixe em branco.';
      if (!v('signupCity')) p.signupCity = 'Informe sua cidade.';
      if (!AQ.UFS.includes(v('signupUf'))) p.signupUf = 'Escolha o estado.';
    } else if (scope === 2) {
      if (!v('signupEmail')) p.signupEmail = 'Informe seu e-mail.'; else if (!AQ.isValidEmail(v('signupEmail'))) p.signupEmail = 'E-mail inválido. Confira o @ e o domínio (ex.: nome@gmail.com).';
      const pass = $('signupPass').value;
      if (pass.length < 8) p.signupPass = pass ? 'A senha precisa ter pelo menos 8 caracteres (faltam ' + (8 - pass.length) + ').' : 'Crie uma senha com pelo menos 8 caracteres.';
      if (!$('signupPass2').value) p.signupPass2 = 'Repita a senha para confirmar.'; else if ($('signupPass2').value !== pass) p.signupPass2 = 'As senhas não conferem.';
      if (!$('signupTerms').checked) p.signupTerms = 'Aceite a Política de Privacidade e os Termos para continuar.';
    } else if (scope === 3) {
      if (!/^\d{6}$/.test(v('signupCode'))) p.signupCode = 'Digite os 6 dígitos recebidos por e-mail.';
    }
    return p;
  }
  function paneOf(scope) { return scope === 'login' ? $('loginForm') : document.querySelector(`#signupForm .step-pane[data-step="${scope}"]`); }
  function boxOf(scope) {
    const pane = paneOf(scope);
    let box = pane.querySelector(':scope > .form-issues');
    if (!box) {
      box = document.createElement('div'); box.className = 'form-issues'; box.hidden = true; box.setAttribute('role', 'alert');
      const anchor = scope === 'login' ? pane.querySelector('button[type=submit]') : pane.querySelector('.step-actions');
      anchor.before(box);
    }
    return box;
  }
  function paintField(id, message) {
    if (id === 'signupTerms') { const e = $('signupTermsError'); e.textContent = message || ''; e.style.display = message ? 'block' : 'none'; $(id).setAttribute('aria-invalid', String(!!message)); return; }
    const field = $(id + 'Field') || $(id).closest('.field');
    if (!field) return;
    const msg = field.querySelector('.field-error-msg');
    if (msg && message) msg.textContent = message;
    field.classList.toggle('error', !!message);
    $(id).setAttribute('aria-invalid', String(!!message));
  }
  function focusField(id) {
    const el = $(id), target = id === 'signupTerms' ? el.closest('label') : el;
    try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
    setTimeout(() => { try { el.focus({ preventScroll: true }); } catch (_) {} }, 300);
  }
  function renderIssues(scope, problems) {
    const box = boxOf(scope), ids = Object.keys(problems);
    STEP_IDS[scope].forEach(id => paintField(id, problems[id]));
    box.classList.remove('server');
    if (ids.length < 2) { box.hidden = true; box.innerHTML = ''; return; } // um só: a mensagem no campo basta
    box.hidden = false;
    box.innerHTML = `<p class="form-issues-title">Corrija ${ids.length} campos para continuar:</p><ul></ul>`;
    ids.forEach(id => {
      const li = document.createElement('li'), b = document.createElement('button'), strong = document.createElement('strong');
      b.type = 'button'; strong.textContent = LABELS[id];
      b.append(strong, document.createTextNode(' — ' + problems[id]));
      b.onclick = () => focusField(id);
      li.append(b); box.querySelector('ul').append(li);
    });
  }
  const tried = new Set();
  function check(scope) {
    tried.add(scope);
    const problems = problemsFor(scope), ids = Object.keys(problems);
    renderIssues(scope, problems);
    if (!ids.length) return;
    focusField(ids[0]);
    throw validationError(ids.length === 1 ? problems[ids[0]] : `Corrija ${ids.length} campos: ${ids.map(id => LABELS[id]).join(', ')}.`);
  }
  // Depois da primeira tentativa, os avisos acompanham a digitação.
  ['input', 'change'].forEach(ev => ['loginForm', 'signupForm'].forEach(form => $(form).addEventListener(ev, () => {
    const scope = form === 'loginForm' ? 'login' : step;
    if (tried.has(scope)) renderIssues(scope, problemsFor(scope));
  })));
  function showServerError(message) {
    const scope = $('loginForm').classList.contains('active') ? 'login' : step;
    if (scope === 'login') return; // o login já tem o próprio aviso no topo
    const box = boxOf(scope);
    box.hidden = false; box.classList.add('server');
    box.innerHTML = '<p class="form-issues-title"></p>';
    box.querySelector('p').textContent = message;
  }
  function validateData() { check(1); }
  function signupData() {
    const [day, month, year] = value('signupBirth').split('/');
    return { nome: value('signupName'), cpf: AQ.onlyDigits(value('signupCpf')), nascimento: `${year}-${month}-${day}`, telefone: AQ.onlyDigits(value('signupPhone')), genero: value('signupGender'), endereco: { cep: AQ.onlyDigits(value('signupCep')), cidade: value('signupCity'), uf: value('signupUf') }, notifEmail: $('signupNotif').checked, termosAceitosEm: new Date().toISOString() };
  }
  function validateAccess() { check(2); }
  $('signupNext').onclick = () => { try { validateData(); go(2); try { $('signupForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} } catch(e) { toast(e.message); } };
  $('signupBack').onclick = () => go(1);
  $('signupBack2').onclick = () => go(2);
  function updateTimer() {
    const remaining = Math.max(0, Math.ceil((nextSend - Date.now()) / 1000));
    $('smsResend').disabled = busy || remaining > 0;
    $('smsResend').textContent = remaining ? `Reenviar em ${remaining}s` : 'Reenviar código';
    $('smsTimer').textContent = 'Código válido por 5 minutos. Confira também o spam.';
  }
  async function send(resend) {
    // Reenviar (etapa 3) só precisa do e-mail pendente: no fluxo "Já criei a conta" os
    // dados do cadastro estão vazios e validá-los mandaria a pessoa de volta à etapa 1.
    if (resend) {
      if (nextSend > Date.now()) throw validationError('Aguarde um minuto antes de solicitar outro código.');
      if (!pendingEmail) throw validationError('Volte e informe seu e-mail para receber o código.');
      await AQ.auth.resendSignup(pendingEmail);
      nextSend = Date.now() + 60000; $('signupCode').value = ''; updateTimer();
      toast('Código reenviado. Confira seu e-mail e a pasta de spam.');
      return;
    }
    if (Object.keys(problemsFor(1)).length) { go(1); validateData(); }
    validateAccess();
    const email = value('signupEmail').toLowerCase(), data = signupData();
    const signature = JSON.stringify({ email, ...data, termosAceitosEm: undefined });
    if (nextSend > Date.now()) throw validationError('Aguarde um minuto antes de solicitar outro código.');
    if (pendingEmail === email && pendingSignature === signature) {
      await AQ.auth.resendSignup(email);
    } else {
      await AQ.auth.signup(email, $('signupPass').value, data); pendingSignature = signature;
    }
    pendingEmail = email; nextSend = Date.now() + 60000;
    $('verifyDestinoLabel').textContent = email; $('signupCode').value = ''; go(3); updateTimer();
    toast('Código enviado. Confira seu e-mail e a pasta de spam.');
  }
  $('signupSendCode').onclick = () => run(() => send(false));
  $('smsResend').onclick = () => run(() => send(true));
  $('signupCode').oninput = () => $('signupCode').value = $('signupCode').value.replace(/\D/g, '').slice(0, 6);
  $('signupForm').onsubmit = e => { e.preventDefault(); if (step !== 3) return; run(async () => {
    check(3);
    const profile = await AQ.auth.verifySignup(pendingEmail, value('signupCode'));
    $('signupPass').value = ''; $('signupPass2').value = ''; location.assign(destination(profile));
  }); };
  $('loginForm').onsubmit = e => { e.preventDefault(); run(async () => {
    $('loginErrorBanner').classList.remove('visible');
    check('login');
    try { const profile = await AQ.auth.login(value('loginEmail'), $('loginPass').value); location.assign(destination(profile)); }
    catch(error) { $('loginErrorText').textContent = AQ.auth.message(error); $('loginErrorBanner').classList.add('visible'); throw error; }
  }); };
  // Retomar a confirmação sem guardar senha ou código no navegador.
  const resume = document.createElement('button'); resume.type = 'button'; resume.className = 'link-btn'; resume.textContent = 'Já criei a conta, mas ainda não confirmei meu e-mail';
  $('forgotPassLink').parentElement.appendChild(resume);
  resume.onclick = () => run(async () => {
    const email = value('loginEmail').toLowerCase();
    if (!AQ.isValidEmail(email)) throw validationError('Preencha seu e-mail no campo acima.');
    await AQ.auth.resendSignup(email); pendingEmail = email; nextSend = Date.now() + 60000;
    tab('signup'); go(3); $('verifyDestinoLabel').textContent = email; toast('Se houver cadastro pendente, você receberá um código.');
  });
  setInterval(updateTimer, 1000); window.lucide?.createIcons();
  try {
    const profile = await AQ.authReady, params = new URLSearchParams(location.search);
    const oauthCode = params.get('code'), oauthError = params.get('error');
    if (oauthCode || oauthError) history.replaceState(null, '', location.pathname);
    if (oauthError) toast(AQ.auth.message({ code: oauthError === 'access_denied' ? 'oauth_cancelled' : 'oauth_failed' }));
    else if (oauthCode) await run(async () => { location.assign(destination(await AQ.auth.completeOAuth(oauthCode))); });
    else if (profile && !params.has('motivo')) location.replace(destination(profile));
    if (params.get('motivo') === 'senha-recuperada') toast('Senha alterada. Entre com sua nova senha.');
  } catch(error) { toast(AQ.auth.message(error)); }
})();
