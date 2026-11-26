/* O pacote publicado substitui o identificador pelo hash dos arquivos públicos. */
const VERSAO = "desenvolvimento";
const PREFIXO = 'alerta-queimada-offline:' + self.registration.scope + ':';
const CACHE = PREFIXO + VERSAO;
const paginaOffline = new URL('sem-conexao.html', self.registration.scope).href;

self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(CACHE).then(cache =>
    cache.add(new Request(paginaOffline, { cache: 'reload', credentials: 'omit' }))
  ));
});

self.addEventListener('activate', evento => {
  evento.waitUntil((async () => {
    const chaves = await caches.keys();
    await Promise.all(chaves.filter(chave => chave.startsWith(PREFIXO) && chave !== CACHE)
      .map(chave => caches.delete(chave)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch {}
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', evento => {
  if (evento.data === 'ativar-nova-versao') evento.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', evento => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || pedido.mode !== 'navigate' ||
      !pedido.url.startsWith(self.registration.scope)) return;

  // Só a página pública de aviso vai para o cache. Páginas de conta e
  // pedidos de API seguem diretos para a rede, inclusive em caso de erro.
  evento.respondWith((async () => {
    try {
      const antecipada = await Promise.resolve(evento.preloadResponse).catch(() => undefined);
      return antecipada || await fetch(pedido);
    } catch {
      const aviso = await (await caches.open(CACHE)).match(paginaOffline);
      return aviso || new Response('Sem conexão. Em caso de perigo imediato, ligue 193.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
