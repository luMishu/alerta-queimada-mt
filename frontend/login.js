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
    if (wantsReport()) {
      try { sessionStorage.removeItem(redirectKey); } catch (_) {}
      if (profile.perfil === 'cidadao') return 'denuncia.html';
    }
    return profile.perfil === 'admin' ? 'painel-admin.html' : profile.perfil === 'bombeiro' ? 'painel-bombeiro.html' : 'minhas-denuncias.html';
  }
  const controls = '#loginForm button, #signupForm button, #googleBtn';
  async function run(action) {
    if (busy) return;
    busy = true;
    document.querySelectorAll(controls).forEach(b => b.disabled = true);
    try { await AQ.authReady; await action(); }
    catch (error) { toast(AQ.auth.message(error)); }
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
  const uf = $('signupUf');
  AQ.preencherUF(uf, { defaultUF: 'MT' });
  AQ.prefillCidades?.(uf, $('signupCity'));
  [['signupCpf', AQ.maskCPF], ['signupBirth', AQ.maskDate], ['signupPhone', AQ.maskPhone], ['signupCep', AQ.maskCEP]].forEach(([id, mask]) => AQ.bindMask($(id), mask));
  $('phoneReq').hidden = true; $('signupPhoneHint').style.display = 'flex';
  $('signupPass').oninput = () => { const r = AQ.passwordStrength($('signupPass').value); $('signupStrength').className = 'strength ' + r.cls; $('signupStrength').querySelector('.lbl').textContent = r.label; };
  function validateData() {
    const birth = AQ.parseBirthDate(value('signupBirth'));
    if (value('signupName').split(/\s+/).length < 2) throw validationError('Informe seu nome e sobrenome.');
    if (!AQ.isValidCPF(value('signupCpf'))) throw validationError('Informe um CPF válido.');
    if (!birth.ok || birth.idade < AQ.MIN_AGE) throw validationError('Informe uma data válida. A idade mínima é 16 anos.');
    if (value('signupPhone') && !AQ.isValidPhone(value('signupPhone'))) throw validationError('Informe um telefone válido ou deixe em branco.');
    if (value('signupCep') && !AQ.isValidCEP(value('signupCep'))) throw validationError('Informe um CEP válido.');
    const municipality = AQ.municipio(value('signupCity'), value('signupUf'));
    if (!municipality) throw validationError('Selecione um município válido para o estado escolhido.');
    return municipality;
  }
  function signupData(municipality) {
    const [day, month, year] = value('signupBirth').split('/');
    return { nome: value('signupName'), cpf: AQ.onlyDigits(value('signupCpf')), nascimento: `${year}-${month}-${day}`, telefone: AQ.onlyDigits(value('signupPhone')), genero: value('signupGender'), endereco: { cep: AQ.onlyDigits(value('signupCep')), cidade: municipality.nome, uf: municipality.uf, municipioIbge: municipality.id }, notifEmail: $('signupNotif').checked, termosAceitosEm: new Date().toISOString() };
  }
  function validateAccess() {
    if (!AQ.isValidEmail(value('signupEmail'))) throw validationError('Informe um e-mail válido.');
    if ($('signupPass').value.length < 8) throw validationError('A senha precisa ter pelo menos 8 caracteres.');
    if ($('signupPass').value !== $('signupPass2').value) throw validationError('As senhas não conferem.');
    if (!$('signupTerms').checked) throw validationError('Aceite os termos para continuar.');
  }
  $('signupNext').onclick = () => { try { validateData(); go(2); } catch(e) { toast(e.message); } };
  $('signupBack').onclick = () => go(1);
  $('signupBack2').onclick = () => go(2);
  function updateTimer() {
    const remaining = Math.max(0, Math.ceil((nextSend - Date.now()) / 1000));
    $('smsResend').disabled = busy || remaining > 0;
    $('smsResend').textContent = remaining ? `Reenviar em ${remaining}s` : 'Reenviar código';
    $('smsTimer').textContent = 'Código válido por 5 minutos. Confira também o spam.';
  }
  async function send(resend) {
    if (nextSend > Date.now()) throw validationError('Aguarde um minuto antes de solicitar outro código.');
    let email = pendingEmail;
    if (resend) {
      await AQ.auth.resendSignup(email);
    } else {
      const municipality = validateData();
      validateAccess();
      email = value('signupEmail').toLowerCase();
      const data = signupData(municipality);
      const signature = JSON.stringify({ email, ...data, termosAceitosEm: undefined });
      if (pendingEmail === email && pendingSignature === signature) {
        await AQ.auth.resendSignup(email);
      } else {
        await AQ.auth.signup(email, $('signupPass').value, data);
        pendingSignature = signature;
      }
    }
    pendingEmail = email; nextSend = Date.now() + 60000;
    $('verifyDestinoLabel').textContent = email; $('signupCode').value = ''; go(3); updateTimer();
    toast('Código enviado. Confira seu e-mail e a pasta de spam.');
  }
  $('signupSendCode').onclick = () => run(() => send(false));
  $('smsResend').onclick = () => run(() => send(true));
  $('signupCode').oninput = () => $('signupCode').value = $('signupCode').value.replace(/\D/g, '').slice(0, 6);
  $('signupForm').onsubmit = e => { e.preventDefault(); if (step !== 3) return; run(async () => {
    if (!/^\d{6}$/.test(value('signupCode'))) throw validationError('Digite os 6 dígitos recebidos por e-mail.');
    const profile = await AQ.auth.verifySignup(pendingEmail, value('signupCode'));
    $('signupPass').value = ''; $('signupPass2').value = ''; location.assign(destination(profile));
  }); };
  $('loginForm').onsubmit = e => { e.preventDefault(); run(async () => {
    $('loginErrorBanner').classList.remove('visible');
    try { const profile = await AQ.auth.login(value('loginEmail'), $('loginPass').value); location.assign(destination(profile)); }
    catch(error) { $('loginErrorText').textContent = AQ.auth.message(error); $('loginErrorBanner').classList.add('visible'); throw error; }
  }); };
  // Retomar a confirmação sem guardar senha ou código no navegador.
  const resume = document.createElement('button'); resume.type = 'button'; resume.className = 'link-btn'; resume.textContent = 'Já criei a conta, mas ainda não confirmei meu e-mail';
  $('forgotPassLink').parentElement.appendChild(resume);
  resume.onclick = () => run(async () => {
    const email = value('loginEmail').toLowerCase();
    if (!AQ.isValidEmail(email)) throw validationError('Preencha seu e-mail no campo acima.');
    await AQ.auth.resendSignup(email); pendingEmail = email; pendingSignature = null; nextSend = Date.now() + 60000;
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
