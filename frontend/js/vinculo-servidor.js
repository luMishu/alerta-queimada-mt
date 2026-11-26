(() => {
  const key = 'denuncia_comprovante';
  function show(ticket, profile) {
    if (document.getElementById('linkRecoveryTitle')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'link-recovery-dialog';
    dialog.setAttribute('aria-labelledby', 'linkRecoveryTitle');
    dialog.innerHTML = `<div class="link-recovery-content">
      <span class="link-recovery-kicker">ACOMPANHAMENTO</span>
      <h2 id="linkRecoveryTitle">${location.pathname.endsWith('/denuncia.html') ? 'Denúncia enviada com sucesso' : 'Vincular denúncia à sua conta?'}</h2>
      <p class="link-recovery-account"></p>
      <p class="link-recovery-privacy">Se quiser acompanhar esta denúncia, entre ou crie uma conta. Depois, confirme o vínculo em Minhas denúncias.</p>
      <p role="alert" class="link-recovery-error"></p>
      <div class="link-recovery-actions">
        <button type="button" class="btn btn-primary" data-claim></button>
        <button type="button" class="btn btn-outline" data-decline>Manter anônima</button>
        <button type="button" class="btn btn-ghost" data-later>Decidir depois</button>
      </div></div>`;
    const button = dialog.querySelector('[data-claim]');
    const canClaim = profile?.perfil === 'cidadao';
    if (canClaim) {
      dialog.querySelector('.link-recovery-account').textContent = 'Conta: ' + profile.email;
      dialog.querySelector('.link-recovery-privacy').textContent = 'O vínculo libera o acompanhamento nesta conta. Seu e-mail fica oculto para o bombeiro.';
    }
    button.textContent = canClaim ? 'Vincular à minha conta' : 'Entrar ou criar conta';
    button.onclick = async () => {
      if (!canClaim) {
        location.assign('entrar.html');
        return;
      }
      const actions = [...dialog.querySelectorAll('button')];
      actions.forEach(action => { action.disabled = true; });
      try {
        await AQ.reports.claim(ticket.proof, profile.id);
        sessionStorage.removeItem(key);
        if (location.pathname.endsWith('/minhas-denuncias.html')) location.reload();
        else location.assign('minhas-denuncias.html');
      } catch (error) {
        dialog.querySelector('[role="alert"]').textContent = error.message;
      } finally {
        actions.forEach(action => { action.disabled = false; });
      }
    };
    const leaveSubmission = () => {
      if (location.pathname.endsWith('/denuncia.html')) location.assign('acompanhar.html');
    };
    dialog.querySelector('[data-decline]').onclick = () => {
      sessionStorage.removeItem(key);
      const action = document.querySelector('[data-open-claim]');
      if (action) action.hidden = true;
      dialog.close();
    };
    dialog.querySelector('[data-later]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { dialog.remove(); leaveSubmission(); }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
  }
  AQ.reportClaim = {
    async prepare() {
      const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        byte => byte.toString(16).padStart(2, '0')).join('');
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
      const hash = Array.from(new Uint8Array(digest),
        byte => byte.toString(16).padStart(2, '0')).join('');
      const submissionKey = [
        hash.slice(0, 8), hash.slice(8, 12), '4' + hash.slice(13, 16),
        '8' + hash.slice(17, 20), hash.slice(20, 32),
      ].join('-');
      return { secret, submissionKey };
    },
    offer(proof, profile) {
      const ticket = { proof, until: Date.now() + 7 * 86400000 };
      sessionStorage.setItem(key, JSON.stringify(ticket));
      show(ticket, profile);
    },
  };
  if (location.pathname.endsWith('/minhas-denuncias.html') || location.pathname.endsWith('/acompanhar.html')) {
    AQ.authReady.then(profile => {
      const ticket = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (!ticket || (profile && profile.perfil !== 'cidadao')) return;
      if (ticket.until <= Date.now()) {
        sessionStorage.removeItem(key);
        return;
      }
      const action = document.querySelector('[data-open-claim]');
      if (action) {
        action.hidden = false;
        action.onclick = () => {
          if (sessionStorage.getItem(key)) show(ticket, AQ.auth.current);
        };
      }
      show(ticket, profile);
    }).catch(() => {});
  }
})();
