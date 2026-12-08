/* O pacote publicado substitui o identificador pelo hash dos arquivos públicos. */
const VERSAO = "desenvolvimento";
const PREFIXO = 'alerta-queimada-offline:' + self.registration.scope + ':';
const CACHE = PREFIXO + VERSAO;
const paginaOffline = new URL('sem-conexao.html', self.registration.scope).href;

const paginasPublicas = new Map([
  ['', 'index.html'], ['index', 'index.html'], ['index.html', 'index.html'],
  ['denuncia', 'denuncia.html'], ['denuncia.html', 'denuncia.html']
]);
const arquivosPublicos = [
  'sem-conexao.html', 'index.html', 'denuncia.html', 'manifest.webmanifest',
  'account-utils.js', 'vendor/supabase-2.118.0.js', 'supabase-config.js',
  'auth-client.js', 'reports-client.js', 'session-guard.js', 'theme.js', 'user-menu.js',
  'bibliotecas/icones/lucide.min.js', 'localizacao-inicial.js', 'index.js', 'denuncia.js',
  'dados/municipios.js', 'js/municipios.js', 'js/relato-audio.js',
  'js/vinculo-servidor.js', 'js/telegram-servidor.js', 'heatmap-layer.js',
  'js/acessibilidade.js', 'js/pwa.js', 'js/fila-denuncias.js',
  'css/base.css', 'css/inicio.css', 'css/denuncia.css', 'css/comum.css',
  'css/acessibilidade.css', 'css/pwa.css',
  'imagens/queimada1-640.webp', 'imagens/queimada1.webp', 'imagens/queimada2.webp',
  'imagens/queimada3.webp', 'imagens/queimada4.webp',
  'imagens/icone-192.png', 'imagens/icone-512.png'
];
const urlPublica = arquivo => new URL(arquivo, self.registration.scope).href;
const recursosPublicos = new Set(arquivosPublicos.map(urlPublica));

self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    arquivosPublicos.map(arquivo => new Request(urlPublica(arquivo), {
      cache: 'reload', credentials: 'omit'
    }))
  )));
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
  if (pedido.method !== 'GET' || !pedido.url.startsWith(self.registration.scope)) return;
  const url = new URL(pedido.url);
  const navegacao = pedido.mode === 'navigate';
  if (!navegacao && !recursosPublicos.has(url.href)) return;

  evento.respondWith((async () => {
    try {
      const antecipada = await Promise.resolve(evento.preloadResponse).catch(() => undefined);
      return antecipada || await fetch(pedido);
    } catch {
      const cache = await caches.open(CACHE);
      const pagina = paginasPublicas.get(url.href.slice(self.registration.scope.length).split('?')[0]);
      if (!navegacao) return (await cache.match(url.href)) || Response.error();
      const destino = pagina ? urlPublica(pagina) : paginaOffline;
      const salvo = await cache.match(destino);
      // Hospedagens estáticas podem redirecionar /index.html para /.
      if (salvo?.redirected) return new Response(salvo.body, { headers: salvo.headers });
      return salvo || new Response('Sem conexão. Em caso de perigo imediato, ligue 193.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
