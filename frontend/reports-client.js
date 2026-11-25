(function(){
  'use strict';
  const client=AQ.auth.client, config=window.FIRE_FORCE_SUPABASE;
  const statuses={recebida:'pendente',em_analise:'analise',validada:'analise',encaminhada:'em_andamento',resolvida:'concluida',rejeitada:'invalida',arquivada:'concluida'};
  function fromRow(row){
    const details=row.detalhes||{};
    return {...details,id:row.id,protocolo:row.protocolo,status:statuses[row.status]||'pendente',rawStatus:row.status,versao:row.versao,anonima:row.anonima??row.denunciante_id===null,userEmail:row.userEmail||null,riscoAVida:details.riscoAVidaResposta==='sim'?true:details.riscoAVidaResposta==='nao'?false:null,criadaEm:Date.parse(row.criado_em),descricao:row.descricao,
      endereco:details.endereco||{municipio:row.municipio},arquivos:row.midias_denuncia||[],
      historico:(row.historico_status||[]).map(h=>({status:statuses[h.status_novo]||'pendente',data:Date.parse(h.criado_em),nota:h.observacao||''})).sort((a,b)=>a.data-b.data)};
  }
  async function request(body,token){
    const headers={apikey:config.publishableKey};
    if(token)headers.Authorization='Bearer '+token;
    if(!(body instanceof FormData))headers['Content-Type']='application/json';
    let response;
    try{response=await fetch(config.url+'/functions/v1/denuncias',{method:'POST',headers,body:body instanceof FormData?body:JSON.stringify(body)});}
    catch(_){throw Error('Não foi possível conectar. Confira sua internet e tente novamente.');}
    let result;
    try{result=await response.json();}catch(_){throw Error('O servidor está indisponível. Tente novamente.');}
    if(!response.ok)throw Error(result.error||'Não foi possível concluir o envio. Tente novamente.');
    return result;
  }
  // Relato em áudio: o link assinado dura 60 s, então o áudio é baixado inteiro e tocado
  // da memória (avançar e voltar continuam funcionando depois que o link expira).
  function mountAudio(container,media,notify){
    const box=document.createElement('div'),heading=document.createElement('h4'),button=document.createElement('button'),player=document.createElement('audio'),hint=document.createElement('p');
    box.className='private-media-audio';heading.textContent='Relato em áudio';
    button.type='button';button.className='btn btn-outline btn-sm';button.textContent='▶ Ouvir áudio';
    player.controls=true;player.preload='auto';player.style.display='none';player.style.width='100%';hint.setAttribute('role','status');
    let objectUrl=null;
    button.onclick=async()=>{
      button.disabled=true;hint.textContent='Carregando áudio…';
      try{
        const url=await AQ.reports.media(media.caminho_storage);
        let src=url;
        try{
          const response=await fetch(url);
          if(!response.ok)throw Error('Não foi possível carregar o áudio. Tente de novo.');
          if(objectUrl)URL.revokeObjectURL(objectUrl);
          src=objectUrl=URL.createObjectURL(await response.blob());
        }catch(error){if(!(error instanceof TypeError))throw error;} // sem CORS: toca direto do link assinado
        player.src=src;player.style.display='';button.style.display='none';hint.textContent='';
        try{player.play()?.catch?.(()=>{});}catch(_){}
      }catch(error){hint.textContent=error.message;notify(error.message);}
      finally{button.disabled=false;}
    };
    box.append(heading,button,player,hint);container.appendChild(box);
  }
  AQ.reports={
    fromRow,
    mountMedia(container,allFiles,notify){
      if(!allFiles?.length)return;
      allFiles.filter(m=>m.tipo_midia==='audio').forEach(media=>mountAudio(container,media,notify));
      const files=allFiles.filter(m=>m.tipo_midia!=='audio');
      if(!files.length)return;
      const heading=document.createElement('h4');heading.textContent='Anexos privados';container.appendChild(heading);
      files.forEach((media,i)=>{
        const group=document.createElement('div'),button=document.createElement('button'),link=document.createElement('a'),hint=document.createElement('p');
        group.className='private-media-item';button.type='button';button.className=link.className='btn btn-outline btn-sm';
        button.textContent=`Abrir anexo ${i+1}`;link.textContent=`Visualizar anexo ${i+1}`;
        link.target='_blank';link.rel='noopener noreferrer';link.hidden=true;hint.setAttribute('role','status');
        let timer,expires=0;
        function expire(){link.hidden=true;link.removeAttribute('href');button.textContent=`Abrir anexo ${i+1}`;hint.textContent='O link expirou. Abra o anexo novamente para continuar.';}
        link.onclick=event=>{if(Date.now()>=expires){event.preventDefault();expire();}};
        button.onclick=async()=>{
          button.disabled=true;
          try{
            const url=await AQ.reports.media(media.caminho_storage);
            clearTimeout(timer);expires=Date.now()+55000;link.href=url;link.hidden=false;
            button.textContent=`Renovar link do anexo ${i+1}`;hint.textContent='Link temporário disponível por até 1 minuto.';
            timer=setTimeout(expire,55000);
          }catch(error){clearTimeout(timer);expire();hint.textContent=error.message;notify(error.message);}
          finally{button.disabled=false;}
        };
        group.append(button,link,hint);container.appendChild(group);
      });
    },
    async submit(data,files,key,audio){
      const form=new FormData();form.append('dados',JSON.stringify(data));form.append('chave',key);
      for(const file of files)form.append('arquivos',file);
      // Relato em áudio gravado no formulário (só quando a pessoa escolheu gravar).
      if(audio&&data.relato==='audio'){
        const ext=({'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a'})[String(audio.type).split(';')[0]]||'webm';
        form.append('audio',audio,'relato.'+ext);
      }
      let token;
      if(data.vincular){
        const {data:{session},error}=await client.auth.getSession();
        if(error||!session)throw Error('Entre novamente para vincular a denúncia à sua conta.');
        token=session.access_token;
      }
      return request(form,token);
    },
    async mine(){
      const profile=await AQ.auth.refresh();
      if(!profile)throw Error('Entre novamente para ver suas denúncias.');
      const rows=[];let page=0;
      for(;;){
        const {data,error}=await client.from('denuncias').select('*,historico_status(status_novo,criado_em,observacao),midias_denuncia(id,caminho_storage,tipo_midia)').eq('denunciante_id',profile.id).order('criado_em',{ascending:false}).order('id').range(page*200,page*200+199);
        if(error)throw Error('Não foi possível carregar suas denúncias. Tente novamente.');
        rows.push(...data);if(data.length<200)break;page++;
      }
      return rows.map(fromRow);
    },
    async lookup(protocolo){
      const {denuncia:d}=await request({protocolo});if(!d)return null;
      return {protocolo:d.protocolo,status:statuses[d.status]||'pendente',criadaEm:Date.parse(d.criado_em),tipo:d.tipo,gravidade:d.gravidade,local:{municipio:d.municipio},historico:(d.historico||[]).map(h=>({status:statuses[h.status]||'pendente',data:Date.parse(h.data)}))};
    },
    async media(path){
      const {data,error}=await client.storage.from('denuncias').createSignedUrl(path,60);
      if(error)throw Error('Não foi possível abrir o anexo. Entre novamente e tente outra vez.');
      return data.signedUrl;
    }
  };
})();
