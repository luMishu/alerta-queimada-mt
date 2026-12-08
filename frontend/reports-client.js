(function(){
  'use strict';
  const client=AQ.auth.client, config=window.FIRE_FORCE_SUPABASE;
  const statuses={recebida:'pendente',em_analise:'analise',validada:'analise',encaminhada:'em_andamento',resolvida:'concluida',rejeitada:'invalida',arquivada:'concluida'};
  function fromRow(row){
    const details=row.detalhes||{};
    return {...details,id:row.id,protocolo:row.protocolo,numeroOperacional:row.numero_operacional,status:statuses[row.status]||'pendente',rawStatus:row.status,versao:row.versao,anonima:row.anonima??row.denunciante_id===null,envioAnonimo:row.envio_anonimo??row.anonima,contaVinculadaNome:row.conta_vinculada_nome??null,userEmail:row.userEmail||null,riscoAVida:details.riscoAVidaResposta==='sim'?true:details.riscoAVidaResposta==='nao'?false:null,criadaEm:Date.parse(row.criado_em),descricao:row.descricao,
      endereco:details.endereco||{municipio:row.municipio},arquivos:row.midias_denuncia||[],
      historico:(row.historico_status||[]).map(h=>({status:statuses[h.status_novo]||'pendente',data:Date.parse(h.criado_em),nota:h.observacao||''})).sort((a,b)=>a.data-b.data)};
  }
  async function request(body,token){
    const headers={apikey:config.publishableKey};
    if(token)headers.Authorization='Bearer '+token;
    if(!(body instanceof FormData))headers['Content-Type']='application/json';
    let response;
    try{response=await fetch(config.url+'/functions/v1/denuncias',{method:'POST',headers,body:body instanceof FormData?body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});}
    catch(_){throw Object.assign(Error('Não foi possível conectar. Confira sua internet e tente novamente.'),{falhaConexao:true});}
    let result;
    try{result=await response.json();}catch(_){throw Error('O servidor está indisponível. Tente novamente.');}
    if(!response.ok)throw Object.assign(Error(result.error||'Não foi possível concluir o envio. Tente novamente.'),{status:response.status});
    return result;
  }
  AQ.reports={
    fromRow,
    mountMedia(container,files,notify){
      if(!files?.length)return;
      const heading=document.createElement('h4');heading.textContent='Anexos privados';container.appendChild(heading);
      files.forEach((media,i)=>{
        const group=document.createElement('div'),button=document.createElement('button'),link=document.createElement('a'),hint=document.createElement('p');
        const player=media.tipo_midia==='audio'?document.createElement('audio'):null;
        if(player){player.controls=true;player.hidden=true;player.preload='none';player.setAttribute('aria-label','Ouvir relato gravado');}
        group.className='private-media-item';button.type='button';button.className=link.className='btn btn-outline btn-sm';
        button.textContent=`Abrir anexo ${i+1}`;link.textContent=`Visualizar anexo ${i+1}`;
        link.target='_blank';link.rel='noopener noreferrer';link.hidden=true;hint.setAttribute('role','status');
        let timer,expires=0,audioLocal=null;
        // O link assinado dura 60 s. O áudio é baixado inteiro enquanto o link vale e toca da
        // memória: antes o player era desligado aos 55 s e relatos mais longos eram cortados.
        function expire(){if(player&&!audioLocal){player.pause();player.removeAttribute('src');player.hidden=true;}link.hidden=true;link.removeAttribute('href');button.textContent=`Abrir anexo ${i+1}`;hint.textContent=audioLocal?'Áudio carregado. O link para baixar expirou; abra de novo se precisar baixar.':'O link expirou. Abra o anexo novamente para continuar.';}
        link.onclick=event=>{if(Date.now()>=expires){event.preventDefault();expire();}};
        async function carregarAudio(url){
          hint.textContent='Carregando áudio…';
          try{
            const resposta=await fetch(url);
            if(!resposta.ok)throw Error('Não foi possível carregar o áudio. Tente de novo.');
            const conteudo=await resposta.blob();
            if(audioLocal)URL.revokeObjectURL(audioLocal);
            audioLocal=URL.createObjectURL(conteudo);
            player.src=audioLocal;
          }catch(error){
            if(!(error instanceof TypeError))throw error;
            player.src=url; // sem acesso direto ao arquivo: toca pelo link enquanto ele vale
          }
        }
        button.onclick=async()=>{
          button.disabled=true;
          try{
            const url=await AQ.reports.media(media.caminho_storage);
            clearTimeout(timer);expires=Date.now()+55000;link.href=url;link.hidden=false;
            if(player){await carregarAudio(url);player.hidden=false;}
            button.textContent=`Renovar link do anexo ${i+1}`;
            hint.textContent=player&&audioLocal?'Áudio carregado: pode ouvir inteiro. O link para baixar vale 1 minuto.':'Link temporário disponível por até 1 minuto.';
            timer=setTimeout(expire,55000);
          }catch(error){clearTimeout(timer);expire();hint.textContent=error.message;notify(error.message);}
          finally{button.disabled=false;}
        };
        group.append(button,link);if(player)group.append(player);group.append(hint);container.appendChild(group);
      });
    },
    async statusMecanismo(){
      const resposta = await fetch(config.url+'/functions/v1/denuncias',{
        headers:{apikey:config.publishableKey}, cache:'no-store',signal:AbortSignal.timeout(4000)
      });
      if (resposta.status === 405) return 'funcao_antiga';
      const dados = await resposta.json();
      if (dados.mecanismo !== 'mecanismo-v1') throw Error('Diagnóstico indisponível.');
      return dados.pronto === true ? 'pronto' : 'banco_pendente';
    },
    async verificarRelatoParecido({tipo, endereco}){
      const {data,error}=await client.rpc('verificar_relato_parecido',{p_relato:{tipo,endereco}})
        .abortSignal(AbortSignal.timeout(2500));
      if (error) throw error;
      return data === true;
    },
    async submit(data,files,key,proof,recording){
      const form=new FormData();form.append('dados',JSON.stringify(data));form.append('chave',key);
      for(const file of files)form.append('arquivos',file);
      if(recording)form.append('audio',recording);
      if(proof)form.append('comprovante',proof);
      const {data:{session},error}=await client.auth.getSession();
      if(error || (data.vincular&&!session))throw Error('Entre novamente antes de enviar.');
      return request(form,session?.access_token);
    },
    async claim(proof,accountId){
      const {data,error}=await client.rpc('vincular_envio_anonimo',{p_comprovante:proof,p_conta:accountId});
      if(error?.code==='PGRST202' || error?.code==='42883')throw Error('O servidor ainda não está configurado para vincular denúncias. Seu comprovante foi preservado.');
      if(error||!data)throw Error('Não foi possível vincular. Confira a conta e o prazo do comprovante.');
      return data;
    },
    async mine(perfilInicial){
      const profile=perfilInicial && perfilInicial===AQ.auth.current
        ? perfilInicial : await AQ.auth.refresh();
      if(profile?.perfil!=='cidadao')throw Error('Entre com uma conta de cidadão para ver suas denúncias.');
      const rows=[];let page=0;
      for(;;){
        const {data,error}=await client.from('denuncias').select('*,historico_status(status_novo,criado_em,observacao),midias_denuncia(id,caminho_storage,tipo_midia)').eq('denunciante_id',profile.id).order('criado_em',{ascending:false}).order('id').range(page*200,page*200+199);
        if(error)throw Error('Não foi possível carregar suas denúncias. Tente novamente.');
        rows.push(...data);if(data.length<200)break;page++;
      }
      return rows.map(fromRow);
    },
    async media(path){
      const {data,error}=await client.storage.from('denuncias').createSignedUrl(path,60);
      if(error)throw Error('Não foi possível abrir o anexo. Entre novamente e tente outra vez.');
      return data.signedUrl;
    }
  };
})();
