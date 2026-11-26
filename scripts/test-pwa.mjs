import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const escopo = 'https://exemplo.invalid/app/';
const paginaOffline = escopo + 'sem-conexao.html';
const eventos = new Map();
const guardados = new Map();
const removidos = [];
const cache = {
  async add(pedido) {
    assert.equal(pedido.credentials, 'omit');
    guardados.set(pedido.url, 'aviso offline');
  },
  async match(url) { return guardados.get(url); },
};
let online = true;
let ativacoes = 0;
vm.runInNewContext(readFileSync(new URL('../frontend/sw.js', import.meta.url), 'utf8'), {
  URL, Request, Response,
  caches: {
    open: async () => cache,
    keys: async () => ['outro-site', 'alerta-queimada-offline:' + escopo + ':antigo'],
    delete: async chave => removidos.push(chave),
  },
  self: {
    registration: { scope: escopo },
    clients: { claim: async () => {} },
    skipWaiting: async () => { ativacoes++; },
    addEventListener: (tipo, callback) => eventos.set(tipo, callback),
  },
  fetch: async () => {
    if (!online) throw Error('Sem conexão');
    return 'página da rede';
  },
});

function emitir(tipo, dados = {}) {
  let tarefa;
  eventos.get(tipo)({
    ...dados,
    waitUntil: promessa => { tarefa = promessa; },
    respondWith: promessa => { tarefa = promessa; }
  });
  return tarefa;
}

await emitir('install');
assert.deepEqual([...guardados.keys()], [paginaOffline]);
await emitir('activate');
assert.deepEqual(removidos, ['alerta-queimada-offline:' + escopo + ':antigo']);
const navegacao = { method: 'GET', mode: 'navigate', url: escopo + 'minhas-denuncias.html' };
assert.equal(await emitir('fetch', { request: navegacao }), 'página da rede');
online = false;
assert.equal(await emitir('fetch', { request: navegacao }), 'aviso offline');
for (const request of [
  { ...navegacao, url: 'https://externo.invalid/app/' },
  { ...navegacao, url: escopo + 'anexo', mode: 'cors' },
  { ...navegacao, method: 'POST' }
]) assert.equal(emitir('fetch', { request }), undefined);
assert.deepEqual([...guardados.keys()], [paginaOffline]);
await emitir('message', { data: 'outra-mensagem' });
assert.equal(ativacoes, 0);
await emitir('message', { data: 'ativar-nova-versao' });
assert.equal(ativacoes, 1);
console.log('PASS: o PWA usa a rede para denúncias e contas, guarda somente o aviso público e ativa a atualização a pedido.');
