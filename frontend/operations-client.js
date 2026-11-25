(function(){
  'use strict';
  const client=AQ.auth.client;
  const roleMap={cidadao:'cidadao',operador:'bombeiro',administrador:'admin'};
  const dbRoles={cidadao:'cidadao',bombeiro:'operador',admin:'administrador'};
  const dbStatuses={pendente:'recebida',analise:'em_analise',em_andamento:'encaminhada',concluida:'resolvida',invalida:'rejeitada'};
  const labels={pendente:'Pendente',analise:'Em análise',em_andamento:'Em andamento',concluida:'Concluída',invalida:'Inválida'};
  let snapshot=[];
  function failure(error){
    if(error?.code==='42501')return Error('Seu perfil não tem permissão para essa operação. Entre novamente com uma conta autorizada.');
    if(['PT409','40001'].includes(error?.code))return Error('A ocorrência mudou desde que você a abriu. Atualize a lista e revise antes de salvar.');
    if(error?.code==='P0001')return Error(error.message);
    return Error('Não foi possível concluir no servidor. Tente novamente.');
  }
  async function requireRole(adminOnly=false){
    const p=await AQ.auth.refresh();
    if(!p||!(adminOnly?['admin']:['admin','bombeiro']).includes(p.perfil))throw Error('Entre com uma conta autorizada para continuar.');
    return p;
  }
  async function rpc(name,args){const {data,error}=await client.rpc(name,args);if(error)throw failure(error);return data;}
  AQ.operations={
    get snapshot(){return snapshot;},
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
    async users(){await requireRole(true);return(await rpc('listar_usuarios_painel')).map(u=>({...u,perfil:roleMap[u.papel],criadoEm:Date.parse(u.criado_em)}));},
    async logs(){
      await requireRole(true);
      const {data,error}=await client.from('logs_auditoria').select('id,ator_id,acao,entidade,registro_id,criado_em').order('criado_em',{ascending:false}).limit(100);
      if(error)throw failure(error);
      return data.map(l=>({quando:Date.parse(l.criado_em),usuario:l.ator_id||'Serviço do sistema',acao:l.acao,detalhe:`${l.entidade} · ${l.registro_id||''}`}));
    },
    async emails(id){await requireRole(true);return rpc('listar_avisos_email',{p_denuncia:id});},
    mountEmails(container,record){
      if(AQ.auth.current?.perfil!=='admin')return;
      const section=document.createElement('section'),heading=document.createElement('h4'),body=document.createElement('p'),button=document.createElement('button');
      heading.textContent='Avisos por e-mail';button.type='button';button.className='btn btn-outline btn-sm';button.textContent='Atualizar envios';section.append(heading,body,button);container.appendChild(section);
      const labels={pendente:'Na fila',processando:'Processando',enviado:'Enviado ao provedor',cancelado:'Cancelado pela preferência ou conta',falhou:'Falha no envio'};
      async function refresh(){button.disabled=true;body.textContent='Consultando envios...';try{const jobs=await AQ.operations.emails(record.id);body.textContent=jobs.length?jobs.map(j=>`${labels[j.estado]||j.estado} · ${new Date(j.criado_em).toLocaleString('pt-BR')}${j.erro?' · Confira o provedor e a configuração de envio.':''}`).join('\n'):'Nenhum aviso registrado. São enviados somente em mudanças de status, para contas vinculadas com notificações ativadas.';}catch(e){body.textContent=e.message;}finally{button.disabled=false;}}
      body.style.whiteSpace='pre-line';button.onclick=refresh;refresh();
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
      const proximo=(record.proximoDe||[]).map(v=>near[v]||v).join(', ');
      return item('Situação do fogo',opt[record.situacao]||'Não informada')+
        item('Equipe no local',opt[record.equipeNoLocal]||'Não informado')+
        (proximo?item('Próximo de',proximo,true):'')+
        (record.contato?item('Contato informado',record.contato,true):'');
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
      const info=document.createElement('p');info.textContent='Para invalidar ou reabrir, informe uma justificativa com pelo menos 10 caracteres. A observação fica visível ao denunciante e segue no e-mail de aviso, se ele tiver ativado.';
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
