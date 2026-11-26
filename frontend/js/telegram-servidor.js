/* O código temporário conecta o bot à conta já autenticada. */
AQ.abrirTelegram = function (protocolo) {
  const janela = document.createElement('dialog');
  janela.className = 'link-recovery-dialog';
  janela.setAttribute('aria-labelledby', 'tituloTelegram');
  janela.innerHTML = `<div class="link-recovery-content">
    <h2 id="tituloTelegram">Acompanhar pelo Telegram</h2>
    <div data-protocolo></div>
    <p role="status">Verificando sua conexão…</p>
    <p data-codigo hidden>Se necessário, envie ao bot o código <strong></strong>.</p>
    <div class="link-recovery-actions">
      <a data-bot class="btn btn-primary" target="_blank" rel="noopener noreferrer" hidden>Abrir no Telegram</a>
      <a data-web class="btn btn-outline" target="_blank" rel="noopener noreferrer" hidden>Usar Telegram Web</a>
      <button data-tentar class="btn btn-outline" type="button" hidden>Gerar novo código</button>
      <a class="btn btn-outline" href="minhas-denuncias.html">Minhas denúncias</a>
    </div>
  </div>`;
  AQ.mostrarProtocolo?.(janela.querySelector('[data-protocolo]'), protocolo);
  const mensagem = janela.querySelector('[role="status"]');
  const botao = janela.querySelector('[data-bot]');
  const web = janela.querySelector('[data-web]');
  const tentar = janela.querySelector('[data-tentar]');
  const codigo = janela.querySelector('[data-codigo]');
  let verificador, tentativas;
  function vinculado() {
    clearInterval(verificador);
    mensagem.textContent = 'Telegram conectado. Você receberá avisos da denúncia pelo bot.';
    codigo.hidden = tentar.hidden = botao.hidden = web.hidden = true;
  }
  async function conectar() {
    tentar.hidden = true;
    try {
      if ((await AQ.auth.telegramStatus()).vinculado) { vinculado(); return; }
      const link = await AQ.auth.telegramLink();
      if (!janela.open) return;
      botao.href = link.web;
      web.href = link.webApp;
      codigo.querySelector('strong').textContent = link.code;
      botao.hidden = web.hidden = codigo.hidden = false;
      mensagem.textContent = 'Toque em Abrir no Telegram e depois em Iniciar. O link já leva o código ao bot.';
      tentativas = 0;
      verificador = setInterval(async () => {
        if (++tentativas >= 120) {
          clearInterval(verificador);
          botao.hidden = web.hidden = codigo.hidden = true;
          tentar.hidden = false;
          mensagem.textContent = 'O código expirou. Gere outro para conectar.';
          return;
        }
        try { if ((await AQ.auth.telegramStatus()).vinculado) vinculado(); } catch {}
      }, 5000);
    } catch (erro) {
      mensagem.textContent = AQ.auth.message(erro) + ' Sua denúncia está em Minhas denúncias.';
      tentar.hidden = false;
    }
  }
  tentar.onclick = conectar;
  janela.addEventListener('close', () => { clearInterval(verificador); location.assign('minhas-denuncias.html'); }, { once: true });
  document.body.append(janela);
  janela.showModal();
  conectar();
};
