export function criarLoginProtegido({admin,url,chavePublica,segredo,origens,consultar=fetch}) {
  const texto = new TextEncoder();
  const hmac = crypto.subtle.importKey('raw',texto.encode(segredo),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  async function assinar(valor) {
    const bytes = new Uint8Array(await crypto.subtle.sign('HMAC',await hmac,texto.encode(valor)));
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function rpc(nome,dados) {
    const {data,error} = await admin.rpc(nome,dados);
    if (error) throw Error('protecao_login_indisponivel');
    return data;
  }

  return async req => {
    const origem = req.headers.get('origin');
    const headers = {'content-type':'application/json','cache-control':'no-store','vary':'Origin',
      'access-control-allow-headers':'apikey,authorization,content-type,x-client-info,x-supabase-api-version',
      'access-control-allow-methods':'POST,OPTIONS'};
    if (origem && origens.includes(origem)) headers['access-control-allow-origin']=origem;
    // Auth JS também lê error_code quando a resposta não declara a versão da API.
    const responder = (status,dados) => new Response(
      JSON.stringify(status >= 400 ? {...dados,error_code:dados.code} : dados),{status,headers}
    );
    if (origem && !origens.includes(origem)) return responder(403,{code:'origin_denied'});
    if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if (req.method!=='POST') return responder(405,{code:'method_not_allowed'});
    const limite = (code,msg) => responder(429,{code,msg});
    const bloqueado = () => limite('login_bloqueado','Aguarde antes de tentar entrar com este e-mail novamente.');
    try {
      if (Number(req.headers.get('content-length')) > 8192) return responder(413,{code:'invalid_request'});
      const ip = (req.headers.get('x-forwarded-for') || '').split(',').at(-1).trim();
      if (!ip) return responder(503,{code:'temporarily_unavailable'});
      const dados = await req.json().catch(()=>null);
      const email = typeof dados?.email==='string' ? dados.email.trim().toLowerCase() : '';
      const senha = dados?.password;
      if (email.length>254 || !/^[^\s@]+@[^\s@]+$/.test(email) || typeof senha!=='string' || !senha || senha.length>1024) {
        return responder(400,{code:'invalid_credentials',msg:'E-mail ou senha incorretos.'});
      }
      const origemHash = await assinar('origem:'+ip);
      // O bloqueio acompanha o e-mail mesmo se a origem mudar entre tentativas.
      const chave = await assinar('login-conta:'+email);
      const reserva = {p_chave:chave,p_reserva:crypto.randomUUID()};
      if (!await rpc('reservar_login_protegido',reserva)) {
        return bloqueado();
      }
      let resultado = 'outro';
      let conclusao;
      function concluir() {
        return conclusao ??= rpc('concluir_login_com_tentativas',{...reserva,p_email:email,p_resultado:resultado});
      }
      try {
        // Repetições de uma conta já bloqueada não consomem a cota da rede.
        if (!await rpc('consumir_limite_denuncias',{p_chave:'login-origem:'+origemHash,p_limite:40,p_segundos:60})) {
          return limite('login_limite_rede','A rede atingiu o limite de tentativas. Aguarde um minuto.');
        }
        const resposta = await consultar(url+'/auth/v1/token?grant_type=password',{
          method:'POST',
          headers:{apikey:chavePublica,'content-type':'application/json','x-supabase-api-version':'2024-01-01'},
          body:JSON.stringify({email,password:senha,gotrue_meta_security:dados.gotrue_meta_security}),
          signal:AbortSignal.timeout(10000)
        });
        const retorno = await resposta.json();
        if (resposta.ok && retorno.access_token && retorno.refresh_token) {
          resultado = 'sucesso';
          return responder(200,retorno);
        }
        const code = typeof retorno.code === 'string' ? retorno.code : retorno.error_code;
        if (!resposta.ok && code==='invalid_credentials') {
          // Concluir e consultar o bloqueio na mesma transação do banco.
          resultado = 'falha';
          const restantes = await concluir();
          if (restantes===0) return bloqueado();
          if (restantes===1) return responder(400,{code:'login_resta_uma',msg:'E-mail ou senha incorretos. Resta uma tentativa antes do bloqueio.'});
          if (restantes===2) return responder(400,{code:'login_restam_duas',msg:'E-mail ou senha incorretos. Restam duas tentativas antes do bloqueio.'});
          return responder(400,{code:'invalid_credentials',msg:'E-mail ou senha incorretos.'});
        }
        if (resposta.status===429) {
          return limite('login_limite_provedor','O Supabase limitou temporariamente novos logins. Aguarde e tente novamente.');
        }
        if (code==='email_not_confirmed') return responder(400,{code:'email_not_confirmed'});
        return responder(503,{code:'temporarily_unavailable'});
      } finally {
        await concluir();
      }
    } catch {
      return responder(503,{code:'temporarily_unavailable',msg:'O login está indisponível no momento.'});
    }
  };
}
