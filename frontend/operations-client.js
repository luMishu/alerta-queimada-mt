(function(){
  'use strict';
  const client=AQ.auth.client;
  const roleMap={cidadao:'cidadao',operador:'bombeiro',administrador:'admin'};
  const dbRoles={cidadao:'cidadao',bombeiro:'operador',admin:'administrador'};
  const dbStatuses={pendente:'recebida',analise:'em_analise',em_andamento:'encaminhada',concluida:'resolvida',invalida:'rejeitada'};
  const labels={pendente:'Pendente',analise:'Em análise',em_andamento:'Em andamento',concluida:'Concluída',invalida:'Inválida'};
  let snapshot=[], verificacaoEmCurso;
  function failure(error){
    if(error?.code==='42501')return Error('Seu perfil não tem permissão para essa operação. Entre novamente com uma conta autorizada.');
    if(['PT409','40001'].includes(error?.code))return Error('A ocorrência mudou desde que você a abriu. Atualize a lista e revise antes de salvar.');
    if(error?.code==='P0001')return Error(error.message);
    return Error('Não foi possível concluir no servidor. Tente novamente.');
  }
  async function requireRole(adminOnly=false){
    verificacaoEmCurso ??= AQ.auth.refresh().finally(() => { verificacaoEmCurso = null; });
    const p=await verificacaoEmCurso;
    if(!p||!(adminOnly?['admin']:['admin','bombeiro']).includes(p.perfil))throw Error('Entre com uma conta autorizada para continuar.');
    return p;
  }
  async function rpc(name,args){const {data,error}=await client.rpc(name,args);if(error)throw failure(error);return data;}
  AQ.operations={
    get snapshot(){return snapshot;},
    rotularTabela(corpo){
      const tabela = corpo.closest('table');
      tabela.setAttribute('role','table');
      tabela.tHead.setAttribute('role','rowgroup');
      for (const linha of tabela.tHead.rows) linha.setAttribute('role','row');
      const colunas = [...tabela.tHead.rows[0].cells];
      for (const coluna of colunas) coluna.setAttribute('role','columnheader');
      corpo.setAttribute('role','rowgroup');
      for (const linha of corpo.rows) {
        linha.setAttribute('role','row');
        for (const [indice, celula] of [...linha.cells].entries()) {
          celula.setAttribute('role','cell');
          if (celula.colSpan > 1) continue;
          const rotulo = colunas[indice]?.textContent.trim();
          if (rotulo === 'Ações') {
            celula.dataset.acoes = 'true';
            continue;
          }
          const etiqueta = document.createElement('span');
          etiqueta.className = 'rotulo-celula';
          etiqueta.setAttribute('aria-hidden','true');
          etiqueta.textContent = rotulo;
          const valor = document.createElement('div');
          valor.className = 'valor-celula';
          valor.append(...celula.childNodes);
          celula.append(etiqueta, valor);
        }
      }
    },
    mapPoints(records){
      return records.flatMap(r=>{
        const c=r.endereco?.coordenadas;
        return c&&Number.isFinite(c.latitude)&&Number.isFinite(c.longitude)&&Math.abs(c.latitude)<=90&&Math.abs(c.longitude)<=180
          ? [{r,latitude:c.latitude,longitude:c.longitude}] : [];
      });
    },
    mapSummary(total,located){return `${located} com localização no mapa · ${total-located} sem coordenadas`;},
    async list(){
      await requireRole();const rows=[];
      for(let offset=0;;offset+=200){const page=await rpc('listar_ocorrencias',{p_offset:offset,p_limite:200});rows.push(...page);if(page.length<200)break;}
      snapshot=rows.map(AQ.reports.fromRow);return snapshot;
    },
    async users(){
      await requireRole(true);
      const users = await rpc('listar_usuarios_painel');
      const incomplete = users.filter(user => !Object.hasOwn(user, 'cidade') || !Object.hasOwn(user, 'uf'));
      const locations = new Map();
      for (let offset = 0; offset < incomplete.length; offset += 100) {
        const ids = incomplete.slice(offset, offset + 100).map(user => user.id);
        const {data,error} = await client.from('perfis').select('id,cidade,uf').in('id', ids);
        if (error) throw failure(error);
        for (const address of data) locations.set(address.id, address);
      }
      return users.map(user => ({
        ...user, ...locations.get(user.id), perfil:roleMap[user.papel], criadoEm:Date.parse(user.criado_em)
      }));
    },
    async logs(periodo){
      await requireRole(true);
      const consultar = () => client.from('logs_auditoria')
        .select('id,ator_id,acao,entidade,registro_id,evento:dados_novos->>evento,nome_conta:dados_novos->>nome,numero:dados_novos->>numero_operacional,numero_anterior:dados_anteriores->>numero_operacional,conta_anterior:dados_anteriores->>denunciante_id,conta_nova:dados_novos->>denunciante_id,justificativa:dados_novos->>justificativa,criado_em')
        .order('criado_em',{ascending:false});
      let data;
      if (!periodo) {
        const resposta = await consultar().limit(100);
        if (resposta.error) throw failure(resposta.error);
        data = resposta.data;
      } else {
        data = [];
        const {inicio, fim} = periodo;
        if (inicio && fim && inicio > fim) throw Error('A data inicial deve ser anterior ou igual à data final.');
        for (let offset = 0;; offset += 200) {
          let consulta = consultar().order('id',{ascending:false});
          if (inicio) consulta = consulta.gte('criado_em', inicio + 'T00:00:00-04:00');
          if (fim) {
            const limite = new Date(fim + 'T00:00:00-04:00');
            limite.setUTCDate(limite.getUTCDate() + 1);
            consulta = consulta.lt('criado_em', limite.toISOString());
          }
          const resposta = await consulta.range(offset, offset + 199);
          if (resposta.error) throw failure(resposta.error);
          data.push(...resposta.data);
          if (resposta.data.length < 200) break;
        }
      }
      return data.map(l => {
        const relacao = l.entidade === 'vinculos_operacionais';
        const vinculoCidadao = l.entidade === 'denuncias' && l.acao === 'UPDATE'
          && !l.conta_anterior && l.conta_nova && l.ator_id === l.conta_nova;
        const numero = l.numero || l.numero_anterior;
        const eventoConta = l.entidade === 'perfis' && ['conta_criada','email_confirmado'].includes(l.evento);
        const referencia = l.entidade === 'denuncias' && numero
          ? 'QMD-' + String(numero).padStart(6,'0') : eventoConta && l.nome_conta ? l.nome_conta : l.registro_id;
        const acoes = relacao
          ? { INSERT:'Vinculou relatos', DELETE:'Desfez vínculo de relatos' }
          : { INSERT:'Criação', UPDATE:'Alteração', DELETE:'Exclusão' };
        const eventosConta = {conta_criada:'Conta criada',email_confirmado:'E-mail confirmado'};
        const acao = vinculoCidadao ? 'Vinculou denúncia à conta' : (eventoConta && eventosConta[l.evento]) || acoes[l.acao] || l.acao;
        const entidades = {
          denuncias:'Denúncia', perfis:'Perfil', midias_denuncia:'Anexo',
          validacoes_denuncia:'Validação', atribuicoes_denuncia:'Atribuição',
          vinculos_operacionais:'Relação operacional', mensagens_denuncia:'Mensagem'
        };
        return {
          id: l.id, quando: Date.parse(l.criado_em), usuario: l.ator_id || (eventoConta && l.evento === 'conta_criada' ? 'Cadastro pelo sistema' : 'Serviço do sistema'), acao,
          detalhe: `${entidades[l.entidade] || l.entidade} · ${referencia || ''}${relacao && l.justificativa ? ' · ' + l.justificativa : ''}`
        };
      });
    },
    async detalhesAuditoria(id){
      await requireRole(true);
      return rpc('detalhar_auditoria', {p_log:id});
    },
    async alertasLogin(){return rpc('alertas_login_administracao');},
    async resumoSeguranca(){return rpc('resumo_seguranca');},
    async denunciasComIndicios(){return rpc('resumir_denuncias_com_indicios');},
    async emails(id){await requireRole(true);return rpc('listar_avisos_email',{p_denuncia:id});},
    mountEmails(container,record){
      if(AQ.auth.current?.perfil!=='admin')return;
      const section=document.createElement('section'),heading=document.createElement('h4'),body=document.createElement('p'),button=document.createElement('button');
      heading.textContent='Avisos por e-mail';button.type='button';button.className='btn btn-outline btn-sm';button.textContent='Consultar avisos';section.append(heading,body,button);container.appendChild(section);
      const labels={pendente:'Na fila',processando:'Processando',enviado:'Enviado ao provedor',cancelado:'Cancelado pela preferência ou conta',falhou:'Falha no envio'};
      async function refresh(){button.disabled=true;body.textContent='Consultando envios...';try{const jobs=await AQ.operations.emails(record.id);body.textContent=jobs.length?jobs.map(j=>`${labels[j.estado]||j.estado} · ${j.tipo==='protocolo'?'Protocolo':j.tipo==='status'?'Atualização':'Aviso'} · ${new Date(j.criado_em).toLocaleString('pt-BR')}${j.erro?' · Confira o provedor e a configuração de envio.':''}`).join('\n'):'Nenhum aviso registrado. O recebimento e as atualizações da triagem geram avisos para contas com essa preferência ativada.';}catch(e){body.textContent=e.message;}finally{button.disabled=false;}}
      body.style.whiteSpace='pre-line';
      button.onclick=refresh;refresh();
    },
    async updateStatus(record,status,note){
      await requireRole();
      await rpc('atualizar_status_ocorrencia',{p_id:record.id,p_status:status===record.status?record.rawStatus:dbStatuses[status],p_observacao:note,p_versao:record.versao});
      window.dispatchEvent(new CustomEvent('aq-reports-updated'));
    },
    async updateUser(id,updates){
      await requireRole(true);await rpc('editar_usuario_painel',{p_id:id,p_nome:updates.nome,p_papel:dbRoles[updates.perfil],p_ativo:updates.ativo});
      if(id===AQ.auth.current?.id)await AQ.auth.refresh();
    },
    detailsHtml(record){
      const opt={ativo:'Fogo ativo',controlado:'Controlado',extinto:'Extinto',sim:'Sim',nao:'Não','nao-sei':'Não sei'};
      const near={vegetacao:'Vegetação',casa:'Casas',estrada:'Estrada',comercio:'Comércio',escola:'Escola','area-rural':'Área rural'};
      const item=(label,value,wide)=>`<div class="info-item"${wide?' style="grid-column:1/-1"':''}><div class="label">${label}</div><div class="value">${AQ.esc(value)}</div></div>`;
      const proximo=(Array.isArray(record.proximoDe)?record.proximoDe:[]).map(v=>near[v]||v).join(', ');
      return item('Situação do fogo',opt[record.situacao]||'Não informada')+
        item('Equipe no local',opt[record.equipeNoLocal]||'Não informado')+
        (proximo?item('Próximo de',proximo,true):'')+
        (AQ.auth.current?.perfil==='admin' && record.contato?item('Contato informado',record.contato,true):'');
    },
    mountIndicios(container, record){
      const secao = document.createElement('section');
      secao.className = 'triagem-detalhe-card';
      const titulo = document.createElement('h4');
      titulo.textContent = 'Indícios para triagem';
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'btn btn-outline btn-sm';
      botao.textContent = 'Ver indícios';
      const aviso = document.createElement('p');
      aviso.setAttribute('role','status');
      secao.append(titulo, botao, aviso);
      container.append(secao);
      botao.onclick = async () => {
        botao.disabled = true;
        aviso.textContent = 'Consultando…';
        try {
          const indicios = await rpc('consultar_indicios_triagem', { p_denuncia: record.id });
          if (!indicios) throw Error('Ocorrência indisponível.');
          const linhas = [
            indicios.risco === 'atencao_prioritaria'
              ? 'Atenção prioritária sugerida pelas informações do relato.'
              : 'Risco a avaliar pela equipe.',
            indicios.tem_coordenadas
              ? (indicios.proximas ? `${indicios.proximas === 10 ? '10 ou mais' : indicios.proximas} relato(s) próximo(s) a até 100 metros e com horário próximo. Podem se referir ao mesmo incêndio.`
                : 'Nenhum relato próximo encontrado na janela analisada.')
              : 'Sem coordenadas da ocorrência para comparar com outros relatos.'
          ];
          if (indicios.volume_repetido) linhas.push('Volume recente elevado associado à conta deste envio. Revise antes de tomar qualquer medida.');
          aviso.textContent = linhas.join(' ');
        } catch {
          aviso.textContent = 'Não foi possível consultar os indícios. A triagem pode continuar.';
        } finally {
          botao.disabled = false;
        }
      };
    },
    codigoCurto({numeroOperacional, numero_operacional}){
      const numero = numeroOperacional ?? numero_operacional;
      return numero ? 'QMD-' + String(numero).padStart(6, '0') : '—';
    },
    async agrupamentos(){
      const pares = await rpc('listar_agrupamentos_operacionais');
      const pais = new Map();
      function raiz(id) {
        let atual = id;
        while (pais.has(atual)) atual = pais.get(atual);
        while (pais.has(id) && pais.get(id) !== atual) {
          const pai = pais.get(id);
          pais.set(id, atual);
          id = pai;
        }
        return atual;
      }
      for (const [esquerda, direita] of pares) {
        const a = raiz(esquerda), b = raiz(direita);
        if (a !== b) pais.set(b, a);
      }
      const principais = new Map();
      for (const [esquerda,,principal] of pares) {
        if (principal) principais.set(raiz(esquerda),principal);
      }
      const grupos = new Map();
      for (const [esquerda, direita] of pares) {
        for (const id of [esquerda, direita]) grupos.set(id, principais.get(raiz(id)) || raiz(id));
      }
      return grupos;
    },
    agruparRelatos(lista, grupos, todos) {
      const totais = new Map();
      for (const relato of todos) {
        const grupo = grupos.get(relato.id);
        if (grupo) totais.set(grupo, (totais.get(grupo) || 0) + 1);
      }
      const exibidos = new Set();
      const filtrados = new Map(lista.map(relato => [relato.id, relato]));
      return lista.flatMap(relato => {
        const grupo = grupos.get(relato.id);
        if (grupo && exibidos.has(grupo)) return [];
        if (grupo) exibidos.add(grupo);
        return [{ ...(filtrados.get(grupo) || relato), totalGrupo: totais.get(grupo) || 1 }];
      });
    },
    mountGrupo(container, record, abrirDetalhe, grupos, todos) {
      const grupo = grupos.get(record.id);
      const anterior = container.querySelector('.grupo-relatos');
      container.querySelector('.atalho-relato-principal')?.remove();
      const associados = grupo ? todos.filter(r => r.id !== record.id && grupos.get(r.id) === grupo) : [];
      if (!associados.length) {
        anterior?.remove();
        return;
      }
      const detalhes = document.createElement('details');
      detalhes.className = 'relacao-operacional grupo-relatos';
      const titulo = document.createElement('summary');
      titulo.textContent = `Outros relatos deste grupo (${associados.length})`;
      const principal = associados.find(relato => relato.id === grupo);
      if (principal) {
        const abrirPrincipal = document.createElement('button');
        abrirPrincipal.type = 'button';
        abrirPrincipal.className = 'btn btn-outline btn-sm';
        abrirPrincipal.textContent = 'Abrir relato principal';
        abrirPrincipal.onclick = () => abrirDetalhe(principal.protocolo);
        container.insertBefore(abrirPrincipal, anterior || null);
        abrirPrincipal.classList.add('atalho-relato-principal');
      }
      const lista = document.createElement('ul');
      for (const relato of associados) {
        const item = document.createElement('li');
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn btn-outline btn-sm';
        botao.textContent = `${AQ.operations.codigoCurto(relato)} · ${new Date(relato.criadaEm).toLocaleString('pt-BR')} · ${labels[relato.status] || 'Ver relato'}`;
        botao.onclick = () => abrirDetalhe(relato.protocolo);
        item.append(botao);
        lista.append(item);
      }
      detalhes.append(titulo, lista);
      if (anterior) {
        detalhes.open = anterior.open;
        anterior.replaceWith(detalhes);
      } else {
        container.append(detalhes);
      }
    },
    mountRelacoes(container, record, abrirDetalhe, aoAlterar){
      const bloco = document.createElement('section');
      bloco.className = 'triagem-detalhe-card';
      const titulo = document.createElement('h4');
      titulo.textContent = 'Relatos da mesma ocorrência';
      const abrir = document.createElement('button');
      abrir.type = 'button';
      abrir.className = 'btn btn-outline btn-sm';
      abrir.textContent = 'Conferir relatos relacionados';
      const aviso = document.createElement('p');
      aviso.setAttribute('role','status');
      const lista = document.createElement('div');
      bloco.append(titulo, abrir, aviso, lista);
      container.append(bloco);

      function adicionarGrupo(rotulo, relatos, vinculados) {
        const tituloGrupo = document.createElement('h5');
        tituloGrupo.textContent = rotulo;
        lista.append(tituloGrupo);
        if (!relatos.length) {
          const vazio = document.createElement('p');
          vazio.textContent = vinculados
            ? 'Nenhum vínculo confirmado.'
            : 'Nenhum relato disponível para vincular. A sugestão usa pontos do fogo a até 100 metros e uma diferença de até 30 minutos.';
          lista.append(vazio);
          return;
        }
        for (const relato of relatos) {
          const item = document.createElement('div');
          item.className = 'relacao-operacional';
          const texto = document.createElement('p');
          const data = new Date(relato.criado_em).toLocaleString('pt-BR');
          texto.textContent = `${relato.municipio || 'Município não informado'} · ${data} · ${AQ.operations.codigoCurto(relato)}`;
          const detalhe = document.createElement('button');
          detalhe.type = 'button';
          detalhe.className = 'btn btn-outline btn-sm';
          detalhe.textContent = 'Abrir relato';
          detalhe.onclick = () => abrirDetalhe(relato.protocolo);
          item.append(texto, detalhe);
          if (vinculados) {
            const motivo = document.createElement('p');
            motivo.textContent = 'Motivo do vínculo: ' + relato.justificativa;
            item.append(motivo);
          }
          if (!vinculados || AQ.auth.current?.perfil === 'admin') {
            const form = document.createElement('form');
            const rotuloMotivo = document.createElement('label');
            rotuloMotivo.textContent = 'Justificativa da decisão';
            const motivo = document.createElement('textarea');
            motivo.required = true;
            motivo.minLength = 10;
            motivo.maxLength = 500;
            motivo.rows = 2;
            rotuloMotivo.append(motivo);
            const acao = document.createElement('button');
            acao.type = 'submit';
            acao.className = 'btn btn-outline btn-sm';
            acao.textContent = vinculados ? 'Desfazer vínculo' : 'Confirmar mesma ocorrência';
            form.append(rotuloMotivo, acao);
            form.onsubmit = async evento => {
              evento.preventDefault();
              if (acao.disabled) return;
              if (motivo.value.trim().length < 10) {
                aviso.textContent = 'Informe uma justificativa de pelo menos 10 caracteres.';
                motivo.focus();
                return;
              }
              acao.disabled = true;
              try {
                const alterado = await rpc('alterar_relacao_operacional', {
                  p_relato: record.id, p_outro: relato.id, p_vincular: !vinculados,
                  p_justificativa: motivo.value.trim()
                });
                if (alterado) await aoAlterar?.();
                await carregar(alterado
                  ? (vinculados ? 'Vínculo desfeito.' : 'Relatos vinculados.')
                  : 'O vínculo já havia sido atualizado.');
                abrir.focus();
              } catch (erro) {
                aviso.textContent = erro.message;
              } finally {
                acao.disabled = false;
              }
            };
            item.append(form);
          }
          lista.append(item);
        }
      }
      async function carregar(mensagem = '') {
        abrir.disabled = true;
        aviso.textContent = 'Carregando relatos…';
        try {
          const dados = await rpc('listar_relacoes_operacionais', {p_relato: record.id});
          if (!dados) throw Error('Ocorrência indisponível.');
          lista.replaceChildren();
          adicionarGrupo('Vínculos confirmados', dados.vinculados, true);
          if (dados.principal) {
            const principal = document.createElement('button');
            principal.type = 'button';
            principal.className = 'btn btn-outline btn-sm';
            principal.textContent = 'Abrir relato principal';
            principal.onclick = () => abrirDetalhe(dados.principal.protocolo);
            lista.append(principal);
          } else {
            adicionarGrupo('Possíveis relatos da mesma ocorrência', dados.sugestoes, false);
          }
          aviso.textContent = mensagem;
        } catch {
          aviso.textContent = 'Não foi possível consultar os relatos relacionados agora.';
        } finally {
          abrir.disabled = false;
        }
      }
      abrir.onclick = () => carregar();
      return bloco;
    },
    mountMedia(container,record,notify){
      AQ.reports.mountMedia(container,record.arquivos,notify);
    },
    mountStatus(container,record,onSaved,notify,grupos,todos){
      const principalId = grupos?.get(record.id);
      const podeSincronizar = principalId === record.id && todos.some(relato =>
        relato.id !== record.id && grupos.get(relato.id) === principalId &&
        (relato.rawStatus || relato.status) !== (record.rawStatus || record.status)
      );
      const form=document.createElement('form');form.className='status-update-form';
      const heading=document.createElement('h4');heading.textContent='Atualizar status';form.appendChild(heading);
      const label=document.createElement('label');label.textContent='Novo status';
      const select=document.createElement('select');select.name='status';label.appendChild(select);
      for(const [value,text] of Object.entries(labels)){const option=document.createElement('option');option.value=value;option.textContent=text;option.selected=value===record.status;select.appendChild(option);}
      const noteLabel=document.createElement('label');noteLabel.textContent='Observação (até 1.000 caracteres)';
      const note=document.createElement('textarea');note.name='observacao';note.maxLength=1000;note.rows=3;noteLabel.appendChild(note);
      const button=document.createElement('button');button.type='submit';button.className='btn btn-primary';button.textContent=podeSincronizar?'Salvar e atualizar vinculados':'Salvar atualização';
      const info=document.createElement('p');info.textContent='Para invalidar ou reabrir, informe uma justificativa com pelo menos 10 caracteres. Ao mudar a situação ou salvar uma observação, o cidadão recebe um aviso se tiver ativado os e-mails. A observação também aparece no histórico. Alterar o status do relato principal atualiza os relatos vinculados.';
      if (podeSincronizar) info.textContent += ' Você pode salvar a situação atual para atualizar os vinculados que estiverem em outra situação.';
      if (principalId && principalId !== record.id) info.textContent += ' Este relato é vinculado. Abra o principal para atualizar todo o grupo.';
      form.append(label,noteLabel,info,button);container.appendChild(form);
      let saving=false;
      form.onsubmit=async event=>{
        event.preventDefault();if(saving)return;
        if(select.value===record.status&&!note.value.trim()&&!podeSincronizar){notify('Nenhuma alteração para salvar.');return;}
        saving=true;button.disabled=true;
        try{await AQ.operations.updateStatus(record,select.value,note.value.trim());notify('Atualização salva no banco.');await onSaved();}
        catch(error){notify(error.message);}
        finally{saving=false;button.disabled=false;}
      };
    }
  };
})();
