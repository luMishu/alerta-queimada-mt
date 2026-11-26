const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const cabecalhos = require('./cabecalhos-site.cjs');

const raiz = path.resolve(__dirname, '../frontend');
const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'
};

http.createServer(async (req, res) => {
  function responder(status, corpo, extras = {}) {
    res.writeHead(status, { ...cabecalhos, 'Cache-Control': 'no-store', ...extras });
    res.end(req.method === 'HEAD' ? undefined : corpo);
  }

  if (!['GET', 'HEAD'].includes(req.method)) {
    return responder(405, 'Método não permitido', { Allow: 'GET, HEAD' });
  }

  let url, caminho;
  try {
    url = new URL(req.url, 'http://localhost');
    caminho = decodeURIComponent(url.pathname);
  } catch {
    return responder(400, 'Endereço inválido');
  }
  if (caminho.includes('\\') || caminho.includes('\0') ||
      caminho.split('/').some(parte => parte.startsWith('.') || parte.endsWith('.local'))) {
    return responder(403, 'Endereço não permitido');
  }

  const legado = caminho.match(/^\/(?:Nova pasta\/)?frontend(?:\/(.*))?$/);
  if (legado) {
    const destino = '/' + (legado[1] || 'index.html').replace(/^\/+/, '');
    return responder(302, undefined, { Location: encodeURI(destino) + url.search });
  }

  try {
    const arquivo = await fs.realpath(path.resolve(raiz, '.' + (caminho === '/' ? '/index.html' : caminho)));
    const relativo = path.relative(raiz, arquivo);
    if (path.isAbsolute(relativo) || relativo.split(path.sep).some(parte => parte.startsWith('.') || parte.endsWith('.local'))) {
      return responder(403, 'Endereço não permitido');
    }
    const conteudo = await fs.readFile(arquivo);
    return responder(200, conteudo, {
      'Content-Type': tipos[path.extname(arquivo)] || 'application/octet-stream'
    });
  } catch {
    return responder(404, 'Arquivo não encontrado');
  }
}).listen(5500, '127.0.0.1', () => console.log('Alerta Queimada em http://127.0.0.1:5500'));
