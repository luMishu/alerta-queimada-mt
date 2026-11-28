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
    // A abertura do painel pede ocorrências, contas e auditoria em paralelo.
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
      // Projetos com a RPC anterior ainda podem ler município e UF pela política de administração.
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
    async logs(){
      await requireRole(true);
      const {data,error}=await client.from('logs_auditoria').select('id,ator_id,acao,entidade,registro_id,criado_em').order('criado_em',{ascending:false}).limit(100);
      if(error)throw failure(error);
      return data.map(l=>({quando:Date.parse(l.criado_em),usuario:l.ator_id||'Serviço do sistema',acao:l.acao,detalhe:`${l.entidade} · ${l.registro_id||''}`}));
    },
    async resumoSeguranca(){return rpc('resumo_seguranca');},
    async denunciasComIndicios(){return rpc('listar_denuncias_com_indicios');},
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
    // Campos que o cidadão preenche e a equipe precisa ver no detalhe (o contato só chega ao admin).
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
              ? (indicios.proximas ? `${indicios.proximas === 10 ? '10 ou mais' : indicios.proximas} relato(s) próximo(s) no tempo e no local. Podem se referir ao mesmo incêndio.`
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
    mountMedia(container,record,notify){
      AQ.reports.mountMedia(container,record.arquivos,notify);
    },
    mountStatus(container,record,onSaved,notify){
      const form=document.createElement('form');form.className='status-update-form';
      const heading=document.createElement('h4');heading.textContent='Atualizar status';form.appendChild(heading);
      const label=document.createElement('label');label.textContent='Novo status';
      const select=document.createElement('select');select.name='status';label.appendChild(select);
      for(const [value,text] of Object.entries(labels)){const option=document.createElement('option');option.value=value;option.textContent=text;option.selected=value===record.status;select.appendChild(option);}
      const noteLabel=document.createElement('label');noteLabel.textContent='Observação (até 1.000 caracteres)';
      const note=document.createElement('textarea');note.name='observacao';note.maxLength=1000;note.rows=3;noteLabel.appendChild(note);
      const button=document.createElement('button');button.type='submit';button.className='btn btn-primary';button.textContent='Salvar atualização';
      const info=document.createElement('p');info.textContent='Para invalidar ou reabrir, informe uma justificativa com pelo menos 10 caracteres. Ao mudar a situação ou salvar uma observação, o cidadão recebe um aviso se tiver ativado os e-mails. A observação também aparece no histórico.';
      form.append(label,noteLabel,info,button);container.appendChild(form);
      let saving=false;
      form.onsubmit=async event=>{
        event.preventDefault();if(saving)return;
        if(select.value===record.status&&!note.value.trim()){notify('Nenhuma alteração para salvar.');return;}
        saving=true;button.disabled=true;
        try{await AQ.operations.updateStatus(record,select.value,note.value.trim());notify('Atualização salva no banco.');await onSaved();}
        catch(error){notify(error.message);}
        finally{saving=false;button.disabled=false;}
      };
    }
  };
})();
