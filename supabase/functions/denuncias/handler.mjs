import { InputError, MAX_TOTAL, validateReport, validateFiles, audioTypes, mediaType } from './validation.mjs';

// Injeção de dependências permite testar o mesmo handler publicado sem gravar dados reais.
export function createHandler({admin,secret,origins=['http://127.0.0.1:5500','http://localhost:5500']}){
  return async req=>{
    const origin=req.headers.get('origin');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
      'X-Content-Type-Options':'nosniff',
      'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
    if(origin&&origins.includes(origin))headers['Access-Control-Allow-Origin']=origin;
    const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    if(origin&&!origins.includes(origin))return respond({error:'Origem não autorizada.'},403);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if (req.method === 'GET') {
      const {data,error} = await admin.rpc('status_mecanismo_denuncias');
      const pronto = !error && data === true;
      return respond({ mecanismo: 'mecanismo-v1', pronto }, pronto ? 200 : 503);
    }
    if(req.method!=='POST')return respond({error:'Método não permitido.'},405);
    const staged=[];let committed=false, attemptedCommit=false, writeSucceeded=false, reportId=null;
    async function cleanupStaged(){
      if(committed||!staged.length)return;
      // Se a RPC falhar, a gravação pode ainda estar em curso. Mesmo uma
      // leitura vazia nesse instante não autoriza apagar os arquivos.
      if(attemptedCommit&&!writeSucceeded)return;
      try{
        // Uma resposta perdida não prova rollback: preservar arquivos se o
        // registro existir ou se o banco não conseguir confirmar sua ausência.
        if(attemptedCommit){
          const {data,error}=await admin.from('denuncias').select('id').eq('id',reportId).maybeSingle();
          if(error||data)return;
        }
        const {error}=await admin.storage.from('denuncias').remove(staged);
        if(error)console.error('denuncias_cleanup_failed');
      }catch(_){console.error('denuncias_cleanup_failed');}
    }
    try{
      const contentType=req.headers.get('content-type')||'';
      const mime=contentType.split(';',1)[0].trim().toLowerCase();
      if(mime==='application/json')return respond({error:'Entre em sua conta para acompanhar as denúncias vinculadas.'},403);
      if(mime!=='multipart/form-data')throw new InputError('Formato de envio inválido.');

      const max=MAX_TOTAL+65536;
      if(Number(req.headers.get('content-length')||0)>max)throw new InputError('Envio acima do limite de tamanho.',413);
      const ip=(req.headers.get('x-forwarded-for')||'unknown').split(',').at(-1).trim();
      const bytes=new TextEncoder().encode(secret+':'+ip);
      const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
      const avisoLimite='Muitas tentativas de envio. Aguarde e tente novamente. Em caso de perigo imediato, ligue 193.';
      const limit=async(key,max,seconds)=>{
        const {data,error}=await admin.rpc('consumir_limite_denuncias',{p_chave:key,p_limite:max,p_segundos:seconds});
        if(error)throw Error('rate_backend');
        if(!data)throw new InputError(avisoLimite,429);
      };
      // O limite por origem vem antes do global.
      const { data: podeEnviar, error: erroRajada } = await admin.rpc('consumir_rajada_denuncias', { p_origem: digest });
      if (erroRajada) throw Error('rate_backend');
      if (!podeEnviar) throw new InputError(avisoLimite,429);
      await limit('envio:'+digest,10,3600);
      await limit('envio-global',500,3600);
      const reader=req.body?.getReader(), chunks=[];let total=0;
      if(!reader)throw new InputError('Envio vazio.');
      for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new InputError('Envio acima do limite de tamanho.',413);}chunks.push(value);}
      const body=new Blob(chunks,{type:contentType});
      let form;
      try {
        form=await new Response(body,{headers:{'Content-Type':contentType}}).formData();
      } catch (error) {
        if (error instanceof TypeError) throw new InputError('Formato de envio inválido.');
        throw error;
      }
      for(const campo of ['dados','chave','comprovante','audio']){
        if(form.getAll(campo).length>1)throw new InputError('O envio tem campos repetidos.');
      }
      const relato=form.get('dados');
      if(typeof relato!=='string'||relato.length>16384)throw new InputError('Dados de envio inválidos.');
      const raw=JSON.parse(relato);
      const files=form.getAll('arquivos');
      const campoAudio=form.get('audio');
      if(campoAudio!==null){
        if(typeof campoAudio==='string' || !audioTypes.includes(mediaType(campoAudio)))throw new InputError('Gravação inválida.');
        files.push(campoAudio);
      }
      if(files.some(f=>typeof f==='string'))throw new InputError('Arquivo inválido.');
      await validateFiles(files);
      const dados=validateReport(raw, files.some(file=>audioTypes.includes(mediaType(file))));
      const key=String(form.get('chave')||''), proof=form.get('comprovante');
      if(proof!==null && (raw.vincular===true || typeof proof!=='string'||!/^[a-f0-9]{64}$/.test(proof)))throw new InputError('Comprovante inválido.');
      const proofHash=proof===null ? null : [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof)))].map(b=>b.toString(16).padStart(2,'0')).join('');
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key))throw new InputError('Identificador de envio inválido. Atualize a página.');
      let userId=null,sessionId=null;
      const token=(req.headers.get('authorization')||'').replace(/^Bearer /i,'');
      if(raw.vincular===true || token){
        if(!token)throw new InputError('Entre na sua conta antes de enviar.',401);
        const {data,error}=await admin.auth.getUser(token);
        if(error||!data?.user?.email_confirmed_at)throw new InputError('Sua sessão expirou. Entre novamente.',401);
        userId=data.user.id;
        // Decodificar só depois de getUser validar a assinatura e a identidade.
        const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
        sessionId=claims.session_id;
        const {data:valid,error:sessionError}=await admin.rpc('verificar_sessao_denuncia',{p_usuario:userId,p_sessao:sessionId});
        if(sessionError)throw Error('session_backend');
        if(!valid)throw new InputError('Sua sessão expirou ou a conta está inativa. Entre novamente.',401);
        await limit('usuario:'+userId,10,3600);
        if(raw.vincular!==true){userId=null;sessionId=null;}
      }
      // Idempotência antes do upload evita reenviar anexos depois de uma resposta perdida.
      const {data:existing,error:existingError}=await admin.from('denuncias').select('id,protocolo,denunciante_id').eq('chave_envio',key).maybeSingle();
      if(existingError)throw Error('query_backend');
      if(existing){if(existing.denunciante_id!==userId)throw new InputError('Identificador de envio inválido.',409);if(!proofHash)return respond({id:existing.id,protocolo:existing.protocolo});
        const {data:verified,error}=await admin.rpc('registrar_denuncia_com_comprovante',{p_id:crypto.randomUUID(),p_chave:key,p_usuario:null,p_sessao:null,p_dados:dados,p_midias:[],p_hash:proofHash});
        if(error)throw new InputError('Comprovante inválido.',409);
        return respond({...verified, vinculoDisponivel:true});
      }
      const id=crypto.randomUUID(), media=[];reportId=id;
      for(const file of files){
        const type=mediaType(file);
        const extension=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/quicktime':'mov','audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a'})[type];
        const path=`${id}/${crypto.randomUUID()}.${extension}`;
        const {error}=await admin.storage.from('denuncias').upload(path,file,{contentType:type,upsert:false});
        if(error)throw Error('upload_backend');
        staged.push(path);media.push({path,type,size:file.size,kind:type.startsWith('image/')?'imagem':audioTypes.includes(type)?'audio':'video'});
      }
      attemptedCommit=true;
      const args={p_id:id,p_chave:key,p_usuario:userId,p_sessao:sessionId,p_dados:dados,p_midias:media};
      if(proofHash)args.p_hash=proofHash;
      const {data:result,error}=await admin.rpc(proofHash?'registrar_denuncia_com_comprovante':'registrar_denuncia',args);
      if(error){
        if(error.code==='23514' && error.message?.includes('Município inválido')){
          // O Postgres confirmou a rejeição da transação. Os uploads não têm referência.
          attemptedCommit=false;
          throw new InputError('Selecione um município válido de Mato Grosso.');
        }
        if(error.message?.includes('Sessão inválida'))throw new InputError('Sua sessão expirou. Entre novamente.',401);
        throw Error('write_backend');
      }
      writeSucceeded=true;
      committed=result.id===id;
      // Uma resposta perdida pode ter ocorrido APÓS o commit. Só limpar anexos
      // se o banco confirmar que o registro não existe; nunca apagar mídia válida.
      await cleanupStaged();
      return respond(proofHash ? {...result, vinculoDisponivel:true} : result);
    }catch(error){
      await cleanupStaged();
      if(error instanceof InputError)return respond({error:error.message},error.status);
      if(error instanceof SyntaxError)return respond({error:'Dados de envio inválidos.'},400);
      console.error('denuncias_request_failed'); // Nunca registrar descrição, contato, token ou anexos.
      return respond({error:'Não foi possível concluir. Seus dados continuam no formulário; tente novamente.'},503);
    }
  };
}
