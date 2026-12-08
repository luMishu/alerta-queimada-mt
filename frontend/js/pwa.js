(() => {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;

  const paginaDenuncia = /\/denuncia\.html$/.test(location.pathname);
  const aviso = document.createElement('aside');
  aviso.className = 'aviso-pwa';
  aviso.hidden = true;
  aviso.setAttribute('aria-label', 'Estado do aplicativo');

  const mensagem = document.createElement('p');
  mensagem.setAttribute('role', 'status');
  const atualizar = document.createElement('button');
  atualizar.type = 'button';
  atualizar.textContent = 'Atualizar agora';
  const fechar = document.createElement('button');
  fechar.type = 'button';
  fechar.textContent = 'Agora não';
  fechar.onclick = () => {
    adiado = versaoPendente;
    dispensouAvisoOffline = !navigator.onLine;
    mostrarAviso();
  };

  let versaoPendente, adiado, versaoSolicitada, dispensouAvisoOffline = false;
  aviso.append(mensagem, atualizar, fechar);

  function mostrarAviso() {
    const offline = !navigator.onLine && !dispensouAvisoOffline;
    const temAtualizacao = versaoPendente && versaoPendente !== adiado;
    aviso.hidden = !offline && !temAtualizacao;
    atualizar.hidden = offline || paginaDenuncia || !temAtualizacao;
    mensagem.textContent = offline
      ? 'Sem internet. Você pode guardar uma denúncia anônima para enviar quando a conexão voltar. Em caso de perigo imediato, ligue 193.'
      : temAtualizacao && paginaDenuncia
        ? 'Nova versão disponível. Termine de preencher a denúncia e atualize em outra página.'
        : temAtualizacao ? 'Nova versão disponível.' : '';
  }

  atualizar.onclick = () => {
    if (!navigator.onLine || paginaDenuncia || !versaoPendente) return;
    versaoSolicitada = versaoPendente;
    atualizar.disabled = true;
    versaoSolicitada.postMessage('ativar-nova-versao');
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (versaoSolicitada && navigator.serviceWorker.controller === versaoSolicitada) location.reload();
    else {
      versaoPendente = null;
      mostrarAviso();
    }
  });
  window.addEventListener('online', () => { dispensouAvisoOffline = false; mostrarAviso(); });
  window.addEventListener('offline', mostrarAviso);

  function registrar() {
    document.body.append(aviso);
    mostrarAviso();
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(registro => {
      function conferir() {
        versaoPendente = navigator.serviceWorker.controller ? registro.waiting : null;
        mostrarAviso();
      }
      function acompanhar(worker) {
        if (!worker) return;
        worker.addEventListener('statechange', conferir);
      }
      registro.addEventListener('updatefound', () => acompanhar(registro.installing));
      acompanhar(registro.installing);
      conferir();
    }).catch(() => {});
  }
  // Registrar depois do carregamento evita competir com o formulário e as imagens.
  if (document.readyState === 'complete') registrar();
  else window.addEventListener('load', registrar, { once: true });
})();
