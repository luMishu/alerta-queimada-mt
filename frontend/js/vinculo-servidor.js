(() => {
  const key = 'denuncia_comprovante';
  function show(ticket, profile) {
    if (document.getElementById('linkRecoveryTitle')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'link-recovery-dialog';
    dialog.setAttribute('aria-labelledby', 'linkRecoveryTitle');
    dialog.innerHTML = `<div class="link-recovery-content">
      <span class="link-recovery-kicker">ACOMPANHAMENTO</span>
      <h2 id="linkRecoveryTitle">Esta denúncia é sua?</h2>
      <p class="link-recovery-account"></p>
      <p class="link-recovery-privacy">Ao confirmar, você poderá acompanhar a denúncia na sua conta. Sua identidade e seus contatos ficam ocultos para o bombeiro.</p>
      <p role="alert" class="link-recovery-error"></p>
      <div class="link-recovery-actions">
        <button type="button" class="btn btn-primary" data-claim></button>
        <button type="button" class="btn btn-outline" data-decline>Manter anônima</button>
        <button type="button" class="btn btn-ghost" data-later>Decidir depois</button>
      </div></div>`;
    const button = dialog.querySelector('[data-claim]');
    const canClaim = profile?.perfil === 'cidadao';
    if (canClaim) dialog.querySelector('.link-recovery-account').textContent = 'Conta: ' + profile.email;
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
    unavailable() {
      const dialog = document.createElement('dialog');
      dialog.className = 'link-recovery-dialog';
      dialog.innerHTML = `<form method="dialog" class="link-recovery-content">
        <h2>Denúncia registrada</h2>
        <p>O servidor não confirmou o comprovante de autoria. O vínculo com uma conta está indisponível para este envio.</p>
        <button type="submit" class="btn btn-primary">Concluir</button>
      </form>`;
      dialog.addEventListener('close', () => location.assign('index.html'), { once: true });
      document.body.append(dialog);
      dialog.showModal();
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
