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
    async emails(id){await requireRole(true);return rpc('listar_avisos_email',{p_denuncia:id});},
    mountEmails(container,record){
      if(AQ.auth.current?.perfil!=='admin')return;
      const section=document.createElement('section'),heading=document.createElement('h4'),body=document.createElement('p'),button=document.createElement('button');
      heading.textContent='Avisos por e-mail';button.type='button';button.className='btn btn-outline btn-sm';button.textContent='Atualizar envios';section.append(heading,body,button);container.appendChild(section);
      const labels={pendente:'Na fila',processando:'Processando',enviado:'Enviado ao provedor',cancelado:'Cancelado pela preferência ou conta',falhou:'Falha no envio'};
      async function refresh(){button.disabled=true;body.textContent='Consultando envios...';try{const jobs=await AQ.operations.emails(record.id);body.textContent=jobs.length?jobs.map(j=>`${labels[j.estado]||j.estado} · ${j.tipo==='protocolo'?'Protocolo':j.tipo==='status'?'Atualização':'Aviso'} · ${new Date(j.criado_em).toLocaleString('pt-BR')}${j.erro?' · Confira o provedor e a configuração de envio.':''}`).join('\n'):'Nenhum aviso registrado. O protocolo e as mudanças de status são enviados às contas com avisos ativados.';}catch(e){body.textContent=e.message;}finally{button.disabled=false;}}
      body.style.whiteSpace='pre-line';
      section.addEventListener('aq-email-queued', refresh);
      section.dataset.emailQueue = '';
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
    mountMessage(container,record,notify){
      const form=document.createElement('form');
      form.className='status-update-form email-message-form';
      const heading=document.createElement('h4');
      heading.textContent='Enviar mensagem por e-mail';
      const label=document.createElement('label');
      label.textContent='Mensagem ao cidadão';
      const input=document.createElement('textarea');
      input.required=true;input.maxLength=1000;input.rows=3;
      label.append(input);
      const help=document.createElement('p');
      help.textContent='A mensagem entra no histórico e na fila de e-mail se a conta vinculada aceitar avisos.';
      const status=document.createElement('p');
      status.setAttribute('role','status');
      const button=document.createElement('button');
      button.type='submit';button.className='btn btn-outline';button.textContent='Enviar mensagem';
      form.append(heading,label,help,button,status);
      container.append(form);
      let key,last,sending=false;
      form.onsubmit=async event=>{
        event.preventDefault();
        if(sending)return;
        const message=input.value.trim();
        if(!message){status.textContent='Escreva a mensagem antes de enviar.';input.focus();return;}
        if(message!==last){key=crypto.randomUUID();last=message;}
        sending=true;
        button.disabled=input.disabled=true;
        status.textContent='Enfileirando mensagem…';
        try{
          await requireRole();
          const queued=await rpc('enfileirar_mensagem_denuncia',{p_denuncia:record.id,p_envio:key,p_mensagem:message});
          if(!queued){status.textContent='A denúncia precisa estar vinculada a uma conta com avisos por e-mail ativados.';return;}
          status.textContent='Mensagem colocada na fila de e-mail.';
          notify(status.textContent);
          container.querySelector('[data-email-queue]')?.dispatchEvent(new Event('aq-email-queued'));
          input.value='';last=undefined;
        }catch(error){status.textContent=error.message;}
        finally{sending=false;button.disabled=input.disabled=false;}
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
