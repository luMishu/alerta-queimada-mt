(function () {
  'use strict';
  const validationError = message => Object.assign(new Error(message), { code: 'form_validation' });
  const $ = id => document.getElementById(id);
  let email = '', nextSend = 0, verified = false, busy = false;
  function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(window.toastTimer); window.toastTimer = setTimeout(() => $('toast').classList.remove('show'), 6000); }
  function step(n) {
    ['stepIdentifyForm', 'stepCodeForm', 'stepNewPassForm'].forEach((id, i) => $(id).classList.toggle('active', i + 1 === n));
    document.querySelectorAll('#recoverSteps .step-dot').forEach((el, i) => { el.classList.toggle('active', i + 1 === n); el.classList.toggle('done', i + 1 < n); });
  }
  async function run(action) {
    if (busy) return; busy = true;
    document.querySelectorAll('.auth-form button').forEach(b => b.disabled = true);
    try { await AQ.authReady; await action(); } catch (error) { toast(AQ.auth.message(error)); }
    finally { busy = false; document.querySelectorAll('.auth-form button').forEach(b => b.disabled = false); timer(); }
  }
  async function send() {
    if (nextSend > Date.now()) throw validationError('Aguarde um minuto antes de reenviar.');
    email = $('recEmail').value.trim().toLowerCase();
    if (!AQ.isValidEmail(email)) throw validationError('Informe um e-mail válido.');
    await AQ.auth.requestRecovery(email);
    verified = false; nextSend = Date.now() + 60000;
    $('codeDestinoLabel').textContent = email; $('recCode').value = ''; step(2);
    toast('Se o e-mail estiver cadastrado, você receberá um código. Confira também o spam.');
  }
  function timer() {
    const left = Math.max(0, Math.ceil((nextSend - Date.now()) / 1000));
    $('recResend').disabled = busy || left > 0;
    $('recResend').textContent = left ? `Reenviar em ${left}s` : 'Reenviar código';
    $('recTimer').textContent = 'Código válido por 5 minutos.';
  }
  $('btnEnviarCodigo').onclick = () => run(send);
  $('stepIdentifyForm').onsubmit = e => { e.preventDefault(); run(send); };
  $('recResend').onclick = () => run(send);
  const verify = () => run(async () => {
    const token = $('recCode').value.trim();
    if (!/^\d{6}$/.test(token)) throw validationError('Digite os 6 dígitos recebidos por e-mail.');
    await AQ.auth.verifyRecovery(email, token); verified = true; step(3);
  });
  $('btnVerificarCodigo').onclick = verify;
  $('stepCodeForm').onsubmit = e => { e.preventDefault(); verify(); };
  $('stepNewPassForm').onsubmit = e => { e.preventDefault(); run(async () => {
    if (!verified) throw validationError('Valide o código antes de trocar a senha.');
    const password = $('recNewPass').value;
    if (password.length < 8) throw validationError('A senha precisa ter pelo menos 8 caracteres.');
    if (password !== $('recNewPass2').value) throw validationError('As senhas não conferem.');
    await AQ.auth.resetPassword(password); verified = false;
    $('recNewPass').value = ''; $('recNewPass2').value = '';
    location.assign('entrar.html?motivo=senha-recuperada');
  }); };
  $('btnVoltarIdent').onclick = () => step(1);
  $('btnVoltarCodigo').onclick = () => step(2);
  $('recCode').oninput = () => $('recCode').value = $('recCode').value.replace(/\D/g, '').slice(0, 6);
  $('recNewPass').oninput = () => { const r = AQ.passwordStrength($('recNewPass').value); $('recStrength').className = 'strength ' + r.cls; $('recStrength').querySelector('.lbl').textContent = r.label; };
  document.querySelectorAll('.toggle-pass').forEach(b => b.onclick = () => { const input = $(b.dataset.target); input.type = input.type === 'password' ? 'text' : 'password'; });
  $('menuBtn').onclick = () => $('mainNav').classList.toggle('open');
  setInterval(timer, 1000); window.lucide?.createIcons();
})();
