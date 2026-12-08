(() => {
  const area = document.getElementById('filaDenuncias');
  if (!area || !window.indexedDB || !window.isSecureContext) return;

  const validade = 24 * 60 * 60 * 1000;
  let abertura, executando = false;
  const itens = document.createElement('div');
  const aviso = document.createElement('p');
  aviso.setAttribute('role', 'status');
  area.append(aviso, itens);

  function banco() {
    abertura ??= new Promise((resolver, rejeitar) => {
      const pedido = indexedDB.open('alerta-queimada-envios', 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore('envios', { keyPath: 'chave' });
      pedido.onsuccess = () => resolver(pedido.result);
      pedido.onerror = () => rejeitar(pedido.error);
    }).catch(erro => {
      abertura = undefined;
      throw erro;
    });
    return abertura;
  }

  async function operar(modo, acao) {
    const db = await banco();
    return new Promise((resolver, rejeitar) => {
      const transacao = db.transaction('envios', modo);
      const pedido = acao(transacao.objectStore('envios'));
      transacao.oncomplete = () => resolver(pedido?.result);
      transacao.onabort = () => rejeitar(transacao.error);
    });
  }

  const remover = chave => operar('readwrite', tabela => tabela.delete(chave));
  const salvar = item => operar('readwrite', tabela => tabela.put(item));
  async function vigentes() {
    const lista = await operar('readonly', tabela => tabela.getAll());
    const expirados = lista.filter(item => item.expira <= Date.now());
    if (expirados.length) {
      await operar('readwrite', tabela => expirados.forEach(item => tabela.delete(item.chave)));
      aviso.textContent = 'Um registro local expirou e foi removido deste aparelho.';
      area.hidden = false;
    }
    return lista.filter(item => item.expira > Date.now());
  }

  function botao(rotulo, acao, indisponivel = false) {
    const controle = document.createElement('button');
    controle.className = 'btn btn-outline';
    controle.type = 'button';
    controle.textContent = rotulo;
    controle.disabled = indisponivel;
    controle.onclick = async () => {
      controle.disabled = true;
      try { await acao(); }
      catch { aviso.textContent = 'Não foi possível concluir a ação. Tente novamente.'; }
      finally { controle.disabled = indisponivel; }
    };
    return controle;
  }

  async function mostrar() {
    const lista = await vigentes();
    area.hidden = !lista.length && !aviso.textContent;
    itens.replaceChildren(...lista.map(item => {
      const cartao = document.createElement('div');
      const estado = document.createElement('p');
      estado.textContent = item.enviada
        ? 'Denúncia enviada. Você pode entrar para acompanhar.'
        : item.recusada
          ? 'Não enviada: ' + item.motivo + ' Registre uma nova denúncia com os dados corrigidos. Em caso de perigo imediato, ligue 193.'
          : executando ? 'Conferindo denúncias pendentes…'
            : 'Pendente. O servidor ainda não confirmou o recebimento. Em caso de perigo imediato, ligue 193.';
      const data = document.createElement('small');
      data.textContent = new Date(item.criada).toLocaleString('pt-BR');
      cartao.append(data, estado);
      if (item.recusada) {
        const nova = document.createElement('a');
        nova.className = 'btn btn-outline';
        nova.href = 'denuncia.html';
        nova.textContent = 'Registrar nova denúncia';
        cartao.append(nova, botao('Excluir deste aparelho', async () => {
          await remover(item.chave);
          await mostrar();
        }, executando));
        return cartao;
      }
      if (item.enviada) {
        cartao.append(botao('Acompanhar denúncia', async () => {
          if (!navigator.onLine) {
            aviso.textContent = 'Conecte-se à internet para acompanhar.';
            return;
          }
          AQ.reportClaim.offer(item.comprovante, AQ.auth.current);
          await remover(item.chave);
          await mostrar();
        }));
      } else {
        cartao.append(botao('Tentar enviar agora', enviar, executando || !navigator.onLine));
      }
      cartao.append(botao(item.enviada ? 'Dispensar aviso' : 'Excluir deste aparelho', async () => {
        if (!item.enviada && !confirm('Excluir esta denúncia pendente do aparelho? Se um envio anterior ficou sem resposta, o servidor pode já ter recebido o relato.')) return;
        await remover(item.chave);
        await mostrar();
      }, executando));
      return cartao;
    }));
  }

  async function processar() {
    if (!navigator.onLine || document.hidden || executando) return;
    executando = true;
    try {
      const lista = (await vigentes()).filter(item => !item.enviada && !item.recusada);
      if (!lista.length) return;
      await mostrar();
      for (const item of lista) {
        try {
          const resultado = await AQ.reports.submit(item.dados, item.arquivos, item.chave, item.comprovante, item.audio);
          if (!resultado?.id) throw Error('O servidor não confirmou o recebimento.');
          await salvar({
            chave: item.chave, comprovante: item.comprovante, criada: item.criada,
            expira: Date.now() + validade, enviada: true
          });
          aviso.textContent = 'Denúncia enviada com sucesso.';
        } catch (erro) {
          // Recusa definitiva do servidor (dados inválidos, por exemplo): reenviar não muda
          // nada. Antes ela era reenviada a cada volta à página e ficava "pendente" para sempre.
          const recusada = !erro.falhaConexao && erro.status >= 400 && erro.status < 500
            && ![408, 425, 429].includes(erro.status);
          if (recusada) {
            const motivo = erro.message || 'O servidor recusou esta denúncia.';
            await salvar({
              chave: item.chave, criada: item.criada, expira: Date.now() + validade,
              recusada: true, motivo
            });
            aviso.textContent = 'Uma denúncia guardada não foi aceita pelo servidor: ' + motivo;
            continue;
          }
          aviso.textContent = erro.message || 'O envio continua pendente.';
          if (erro.falhaConexao || !erro.status || erro.status >= 500 || erro.status === 429) break;
        }
      }
    } finally {
      executando = false;
      await mostrar();
    }
  }

  async function enviar() {
    const perfil = await AQ.authReady;
    if (perfil && perfil.perfil !== 'cidadao') return;
    if (navigator.locks) {
      await navigator.locks.request('alerta-queimada-envios', { ifAvailable: true }, obtido => {
        if (obtido) return processar();
      });
    } else await processar();
  }

  function retomar() {
    void enviar().catch(() => {});
  }

  AQ.filaDenuncias = {
    async guardar(dados, arquivos, chave, comprovante, audio) {
      if (dados.vincular || !comprovante) throw Error('A fila aceita somente denúncias anônimas.');
      const item = {
        chave, comprovante, dados: { ...dados, contato: null }, arquivos, audio,
        criada: Date.now(), expira: Date.now() + validade
      };
      await vigentes();
      await operar('readwrite', tabela => {
        const pedido = tabela.get(chave);
        pedido.onsuccess = () => { if (!pedido.result) tabela.add(item); };
      });
      aviso.textContent = 'Denúncia guardada neste aparelho por até 24 horas.';
      await mostrar();
      retomar();
    }
  };

  AQ.authReady.then(() => mostrar()).then(retomar).catch(() => {});
  window.addEventListener('online', retomar);
  window.addEventListener('pageshow', retomar);
  window.addEventListener('offline', () => void mostrar().catch(() => {}));
  document.addEventListener('visibilitychange', retomar);
})();
