import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const ler = arquivo => readFileSync(new URL('../frontend/' + arquivo, import.meta.url), 'utf8');
const inicio = ler('index.html');
assert.match(inicio, /data-localizacao-entrada/);
assert.match(inicio, /src="localizacao-inicial.js"/);
const fonte = ler('localizacao-inicial.js');
const chave = 'aq_initial_location';
const antiga = { latitude: -12, longitude: -55, savedAt: Date.now() };

async function testar(entrada, negar = false) {
  const pagina = entrada ? 'index.html' : 'denuncia.html';
  const dom = new JSDOM(ler(pagina), {
    url: 'https://exemplo.invalid/' + pagina,
    runScripts: 'outside-only'
  });
  const w = dom.window;
  w.sessionStorage.setItem(chave, JSON.stringify(antiga));
  w.sessionStorage.setItem('aq_location_attempt', '1');
  Object.defineProperty(w, 'isSecureContext', { value: true });
  const chamadas = [];
  Object.defineProperty(w.navigator, 'geolocation', {
    value: {
      getCurrentPosition(sucesso, falha, opcoes) {
        chamadas.push(opcoes);
        if (negar) falha({ code: 1 });
        else sucesso({ coords: { latitude: -15, longitude: -56, accuracy: 10 } });
      }
    }
  });

  w.eval(fonte);
  await new Promise(resolver => setImmediate(resolver));
  if (entrada) {
    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0].maximumAge, 0);
    if (negar) {
      assert.equal(w.sessionStorage.getItem(chave), null);
      assert.match(w.document.getElementById('initialLocationStatus').textContent, /Continue normalmente pelo endereço/);
    } else assert.equal(w.AQLocation.getCached().latitude, -15);
  } else {
    assert.equal(chamadas.length, 0);
    assert.equal((await w.AQLocation.request()).latitude, antiga.latitude);
  }
  w.close();
}
await testar(true);
await testar(true, true);
await testar(false);
console.log('PASS: a entrada solicita posição atual; o formulário reaproveita a posição só ao usar o GPS.');
