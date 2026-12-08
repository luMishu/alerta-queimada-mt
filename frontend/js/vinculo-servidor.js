(() => {
  const key = 'denuncia_comprovante';
  const pagina = location.pathname.split('/').pop().replace(/\.html$/, '');
  function comprovantes() {
    const salvo = JSON.parse(sessionStorage.getItem(key) || 'null');
    const lista = Array.isArray(salvo) ? salvo : [salvo];
    return lista.filter(item => item && /^[a-f0-9]{64}$/.test(item.proof) && item.until > Date.now());
  }

  function guardar(lista) {
    if (!lista.length) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(lista.length === 1 ? lista[0] : lista));
  }

  function remover(ticket) {
    const restantes = comprovantes().filter(item => item.proof !== ticket.proof);
    guardar(restantes);
    const action = document.querySelector('[data-open-claim]');
    if (action) action.hidden = restantes.length === 0;
    return restantes[0];
  }

  /* Protocolo da denúncia recém-enviada, com botão Copiar. Sem a consulta pública,
     ele serve de referência para falar com a equipe ou com o 193. */
  AQ.mostrarProtocolo = function (container, protocolo) {
    if (!container || !/^QMD-\d{4}-[A-F0-9]{32}$/.test(protocolo || '')) return;
    const caixa = document.createElement('div'), rotulo = document.createElement('span');
    const numero = document.createElement('strong'), copiar = document.createElement('button');
    caixa.className = 'protocolo-envio';
    rotulo.textContent = 'Protocolo';
    numero.textContent = protocolo;
    copiar.type = 'button';
    copiar.className = 'btn btn-outline btn-sm';
    copiar.textContent = 'Copiar';
    copiar.onclick = async () => {
      try {
        await navigator.clipboard.writeText(protocolo);
        copiar.textContent = 'Copiado';
      } catch {
        const intervalo = document.createRange();
        intervalo.selectNodeContents(numero);
        const selecao = getSelection();
        selecao.removeAllRanges();
        selecao.addRange(intervalo);
        copiar.textContent = 'Selecionado: use Ctrl+C';
      }
    };
    caixa.append(rotulo, numero, copiar);
    container.replaceChildren(caixa);
  };

  function show(ticket, profile) {
    if (document.getElementById('linkRecoveryTitle')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'link-recovery-dialog';
    dialog.setAttribute('aria-labelledby', 'linkRecoveryTitle');
    dialog.innerHTML = `<div class="link-recovery-content">
      <span class="link-recovery-kicker">ACOMPANHAMENTO</span>
      <h2 id="linkRecoveryTitle">${pagina === 'denuncia' ? 'Denúncia enviada com sucesso' : 'Vincular denúncia à sua conta?'}</h2>
      <div data-protocolo></div>
      <p class="link-recovery-account"></p>
      <p class="link-recovery-privacy">Se quiser acompanhar esta denúncia, entre ou crie uma conta. Depois, confirme o vínculo em Minhas denúncias.</p>
      <p role="alert" class="link-recovery-error"></p>
      <div class="link-recovery-actions">
        <button type="button" class="btn btn-primary" data-claim></button>
        <button type="button" class="btn btn-outline" data-decline>Manter anônima</button>
        <button type="button" class="btn btn-ghost" data-later>Vincular depois</button>
      </div></div>`;
    AQ.mostrarProtocolo(dialog.querySelector('[data-protocolo]'), ticket.protocolo);
    const button = dialog.querySelector('[data-claim]');
    const canClaim = profile?.perfil === 'cidadao';
    if (canClaim) {
      dialog.querySelector('.link-recovery-account').textContent = 'Conta: ' + profile.email;
      dialog.querySelector('.link-recovery-privacy').textContent = 'Ao confirmar, seu nome será exibido ao bombeiro e ao administrador como titular da conta vinculada. O vínculo será registrado na auditoria. Seu e-mail continua visível apenas à administração entre os perfis da equipe.';
    }
    if (pagina === 'denuncia') {
      dialog.querySelector('.link-recovery-privacy').append(
        ' Se escolher vincular depois, volte a Minhas denúncias na mesma aba.'
      );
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
        remover(ticket);
        if (pagina === 'minhas-denuncias') location.reload();
        else location.assign('minhas-denuncias.html');
      } catch (error) {
        dialog.querySelector('[role="alert"]').textContent = error.message;
      } finally {
        actions.forEach(action => { action.disabled = false; });
      }
    };
    const leaveSubmission = () => {
      if (pagina === 'denuncia') location.assign('index.html');
    };
    let proximo;
    dialog.querySelector('[data-decline]').onclick = () => {
      proximo = remover(ticket);
      dialog.close();
    };
    dialog.querySelector('[data-later]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (pagina !== 'denuncia' && proximo) show(proximo, AQ.auth.current);
      else leaveSubmission();
    }, { once: true });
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
    offer(proof, profile, protocolo) {
      const ticket = { proof, until: Date.now() + 7 * 86400000, ...(protocolo ? { protocolo } : {}) };
      guardar([ticket, ...comprovantes().filter(item => item.proof !== proof)]);
      show(ticket, profile);
    },
  };
  if (pagina === 'minhas-denuncias' || pagina === 'acompanhar') {
    AQ.authReady.then(profile => {
      const lista = comprovantes();
      guardar(lista);
      const ticket = lista[0];
      if (!ticket || (profile && profile.perfil !== 'cidadao')) return;
      const action = document.querySelector('[data-open-claim]');
      if (action) {
        action.hidden = false;
        action.onclick = () => {
          const atual = comprovantes()[0];
          if (atual) show(atual, AQ.auth.current);
        };
      }
      show(ticket, profile);
    }).catch(() => {});
  }
})();
