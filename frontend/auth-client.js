(function () {
  'use strict';
  const AQ = window.AQ = window.AQ || {};
  const config = window.FIRE_FORCE_SUPABASE;
  const urlSupabase = new URL(config.url);
  function buscarSupabase(recurso, opcoes) {
    const url = new URL(typeof recurso === 'string' || recurso instanceof URL ? recurso : recurso.url);
    if (url.origin === urlSupabase.origin && url.pathname === '/auth/v1/token'
        && url.searchParams.get('grant_type') === 'password') {
      return window.fetch(new URL('/functions/v1/login-protegido', urlSupabase).href, opcoes);
    }
    return window.fetch(recurso, opcoes);
  }
  const client = window.supabase.createClient(config.url, config.publishableKey, {
    global: { fetch: buscarSupabase },
    // PKCE: o retorno do Google traz só um código de uso único, trocado em login.js
    // (detectSessionInUrl fica desligado para a troca ser explícita e controlada).
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' }
  });
  const keys = ['user', 'operador', 'admin'];
  let current = null;
  function clear() { current = null; keys.forEach(k => localStorage.removeItem(k)); }
  function cache(profile) {
    clear(); current = profile;
    if (profile) localStorage.setItem(profile.perfil === 'admin' ? 'admin' : profile.perfil === 'bombeiro' ? 'operador' : 'user', JSON.stringify({ id: profile.id, nome: profile.nome, email: profile.email, perfil: profile.perfil, ativo: profile.ativo }));
    window.dispatchEvent(new CustomEvent('aq-auth-change', { detail: profile }));
    return profile;
  }
  // A foto de perfil é uma preferência local (por conta, neste navegador); o
  // perfil é refeito a partir do banco a cada revalidação e não a guarda.
  const avatarKey = id => 'aq_avatar_' + id;
  function readAvatar(id) {
    try {
      const v = localStorage.getItem(avatarKey(id)) || '';
      return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
    } catch (_) { return ''; }
  }
  function saveAvatar(id, dataUrl) {
    try {
      if (dataUrl) localStorage.setItem(avatarKey(id), dataUrl);
      else localStorage.removeItem(avatarKey(id));
    } catch (_) { /* sem armazenamento: a foto vale só nesta sessão */ }
  }
  function message(error) {
    const code = error?.code, text = error?.message || '';
    if (code === 'form_validation') return text;
    if (['user_already_exists', 'email_exists'].includes(code) || /user already registered/i.test(text)) {
      return 'Este e-mail já tem cadastro. Entre ou recupere a senha.';
    }
    if (code === '23505' && text.includes('perfis_telefone_unico')) return 'Este telefone já está cadastrado em outra conta.';
    if (code === 'weak_password') return 'A senha precisa ter pelo menos 8 caracteres. Escolha uma senha forte e diferente das anteriores.';
    if (code === 'same_password') return 'A nova senha deve ser diferente da senha atual.';
    if (code === 'reauthentication_needed') return 'Confirme seu acesso novamente antes de alterar a senha.';
    if (/sending.*email|smtp/i.test(text)) return 'O provedor não conseguiu enviar o e-mail. Contate o administrador para verificar o SMTP.';
    if (code === 'email_not_confirmed') return 'Confirme seu e-mail com o código recebido antes de entrar.';
    if (code === 'login_resta_uma') return 'E-mail ou senha incorretos. Resta uma tentativa antes do bloqueio.';
    if (code === 'login_restam_duas') return 'E-mail ou senha incorretos. Restam duas tentativas antes do bloqueio.';
    if (code === 'login_bloqueado') return 'Aguarde antes de tentar entrar com este e-mail novamente.';
    if (code === 'login_limite_rede') return 'A rede atingiu o limite de tentativas. Aguarde um minuto.';
    if (code === 'login_limite_provedor') return 'O Supabase limitou temporariamente novos logins. Aguarde e tente novamente.';
    if (code === 'temporarily_unavailable') return 'O login está indisponível no momento. Tente novamente mais tarde.';
    if (code === 'invalid_credentials') return 'E-mail ou senha incorretos.';
    if (error?.status === 429 || code === 'over_request_rate_limit') return 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.';
    if (/rate|too many|seconds/i.test(text)) return 'Muitas solicitações. Aguarde um minuto e tente novamente.';
    if (/otp|token.*expired/i.test(text)) return 'Código inválido ou expirado. Confira o e-mail ou peça outro código.';
    if (/email_address_not_authorized|email.*not.*allowed|email.*not.*authorized/i.test(code + text)) return 'O envio de e-mail precisa ser liberado pelo administrador no SMTP do Supabase.';
    if (/fetch|network/i.test(text)) return 'Não foi possível conectar. Confira a internet e tente novamente.';
    if (/signup_disabled/i.test(code)) return 'Novos cadastros estão temporariamente indisponíveis.';
    if (/provider is not enabled|provider_disabled/i.test(code + text)) return 'O login com o Google ainda não está habilitado. Use e-mail e senha.';
    if (code === 'telegram_unavailable') return 'A conexão com o Telegram ainda não está disponível.';
    if (code === 'oauth_cancelled') return 'Login com o Google cancelado.';
    if (code === 'oauth_failed') return 'Não foi possível entrar com o Google. Tente novamente.';
    if (/database error saving new user|duplicate key/i.test(text)) return 'Não foi possível concluir o cadastro. Confira os dados ou recupere uma conta existente.';
    return 'Não foi possível concluir a operação. Confira os dados e tente novamente.';
  }
  function expiredSession(error) {
    return ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'bad_jwt'].includes(error?.code) || error?.name === 'AuthSessionMissingError';
  }
  async function forgetSession() {
    await client.auth.signOut({ scope: 'local' });
    cache(null);
    return null;
  }
  async function profileFor(user) {
    if (!user?.email_confirmed_at) throw Error('Confirme seu e-mail antes de acessar.');
    const { data, error } = await client.from('perfis').select('*').eq('id', user.id).single();
    if(error?.code==='PGRST116')throw Object.assign(Error('Entre novamente para atualizar seu acesso.'),{code:'profile_inaccessible'});
    if (error) throw Error('Não foi possível carregar seu perfil. Tente novamente.');
    if (!data.ativo) { await client.auth.signOut(); clear(); throw Error('Sua conta está desativada. Contate o administrador.'); }
    // Autorização vem de app_metadata, nunca dos metadados editáveis pelo usuário.
    const papel = user.app_metadata?.papel || 'cidadao';
    const perfil = ({ administrador: 'admin', operador: 'bombeiro', cidadao: 'cidadao' })[papel];
    if (!perfil || data.papel !== papel) throw Error('Perfil de acesso inválido. Contate o administrador.');
    return cache({ id: user.id, email: user.email, nome: data.nome, perfil, ativo: data.ativo,
      cpf: data.cpf || '', nascimento: data.nascimento ? data.nascimento.split('-').reverse().join('/') : '',
      telefone: data.telefone || '', genero: data.genero || '', avatarDataUrl: readAvatar(user.id) || data.avatar_url || '',
      endereco: { cep: data.cep || '', cidade: data.cidade || '', uf: data.uf || '' },
      notifEmail: data.notif_email, telefoneValidado: data.telefone_validado,
      emailValidado: true, criadoEm: Date.parse(data.criado_em) });
  }
  async function refresh() {
    const { data: { session }, error } = await client.auth.getSession();
    if (error) { clear(); if (expiredSession(error)) return forgetSession(); throw error; }
    if (!session) { cache(null); return null; }
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) {
      clear();
      if ([401,403].includes(userError.status) || expiredSession(userError)) {
        return forgetSession();
      }
      throw userError;
    }
    try{return await profileFor(user);}
    catch(error){if(error?.code==='profile_inaccessible')return forgetSession();throw error;}
  }
  AQ.auth = {
    client, message, refresh, saveAvatar, get current() { return current; },
    async signup(email, password, data) {
      const { error, data: result } = await client.auth.signUp({ email, password, options: { data: {
        nome: data.nome, cpf: data.cpf, nascimento: data.nascimento, telefone: data.telefone,
        genero: data.genero, cep: data.endereco.cep, cidade: data.endereco.cidade,
        uf: data.endereco.uf, notif_email: data.notifEmail, termos_aceitos: true
      } } });
      if (error) throw error;
      // O Supabase pode devolver um usuário fictício para um e-mail já confirmado.
      if (Array.isArray(result?.user?.identities) && result.user.identities.length === 0) {
        throw Object.assign(Error('E-mail já cadastrado.'), { code: 'email_exists' });
      }
      if (!result?.user?.id) throw Error('Não foi possível iniciar o cadastro.');
      if (result.session) { await client.auth.signOut(); throw Error('A confirmação por e-mail precisa estar ativada no servidor.'); }
    },
    async resendSignup(email) { const { error } = await client.auth.resend({ type: 'signup', email }); if (error) throw error; },
    async verifySignup(email, token) {
      const { data, error } = await client.auth.verifyOtp({ email, token, type: 'signup' });
      if (error) throw error;
      return profileFor(data.user);
    },
    async login(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error?.name === 'AuthRetryableFetchError' || error?.status === 404 || error?.status >= 500) {
        throw Object.assign(Error('Serviço de login indisponível.'), {code:'temporarily_unavailable'});
      }
      if (error) throw error;
      return profileFor(data.user);
    },
    // O Google confirma o e-mail; conta nova entra sempre como cidadão (trigger no banco).
    async signInWithGoogle() {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: {
        redirectTo: location.origin + '/login.html', queryParams: { prompt: 'select_account' }
      } });
      if (error) throw error;
    },
    async completeOAuth(code) {
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (error || !data?.user) throw Object.assign(Error('oauth_failed'), { code: 'oauth_failed' });
      return profileFor(data.user);
    },
    async logout() {
      const { error } = await client.auth.signOut({ scope: 'global' });
      if (error) throw error;
      cache(null);
    },
    async requestRecovery(email) { const { error } = await client.auth.resetPasswordForEmail(email); if (error) throw error; },
    async verifyRecovery(email, token) {
      const { error } = await client.auth.verifyOtp({ email, token, type: 'recovery' });
      if (error) throw error;
    },
    async resetPassword(password) {
      const { error } = await client.auth.updateUser({ password }); if (error) throw error;
      await this.logout();
    },
    async changePassword(oldPassword, password) {
      if (!current) throw Error('Entre novamente.');
      const { error: loginError } = await client.auth.signInWithPassword({ email: current.email, password: oldPassword });
      if (loginError) throw loginError;
      const { error } = await client.auth.updateUser({ password }); if (error) throw error;
    },
    async updateEmailPreference(expectedId, enabled) {
      const profile = await refresh();
      if (profile?.id !== expectedId || profile?.perfil !== 'cidadao') throw Error('Entre com sua conta de cidadão.');
      const {data,error} = await client.from('perfis').update({notif_email: enabled})
        .eq('id', expectedId).select('notif_email').single();
      if (error) throw error;
      if (current?.id === expectedId) cache({...current, notifEmail:data.notif_email});
      return data.notif_email;
    },
    async updateProfile(profile) {
      if (!current) throw Error('Entre novamente.');
      const { error } = await client.from('perfis').update({ nome: profile.nome, telefone: profile.telefone,
        genero: profile.genero, cep: profile.endereco.cep, cidade: profile.endereco.cidade,
        uf: profile.endereco.uf, notif_email: profile.notifEmail }).eq('id', current.id);
      if (error) throw error;
      return refresh();
    },
    // Telegram (escolhido no envio da denúncia): o código de uso único vai no link do bot;
    // o chat_id nunca chega ao navegador. Para desconectar, a pessoa envia /parar ao bot.
    telegramAvailable() { return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(config.telegramBot || ''); },
    async telegramStatus() {
      const { data, error } = await client.rpc('status_telegram');
      if (error) throw error;
      return data;
    },
    // app: abre o Telegram instalado direto (sem a página de prévia do navegador, que às vezes
    // não repassa o código); web: reserva quando o app não está instalado; code: para colar no bot.
    async telegramLink() {
      if (!this.telegramAvailable()) throw Object.assign(Error('telegram_unavailable'), { code: 'telegram_unavailable' });
      const { data, error } = await client.rpc('gerar_vinculo_telegram');
      if (error) throw error;
      const start = encodeURIComponent(data);
      const app = 'tg://resolve?domain=' + config.telegramBot + '&start=' + start;
      // webApp: Telegram Web já na conversa com o bot e com o código (o botão Start do t.me só funciona com o app instalado).
      return { code: data, app, web: 'https://t.me/' + config.telegramBot + '?start=' + start, webApp: 'https://web.telegram.org/k/#?tgaddr=' + encodeURIComponent(app) };
    }
  };
  clear();
  client.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') {
      cache(null);
      if (/\/(painel-admin|painel-bombeiro|minhas-denuncias)\.html$/.test(location.pathname)) location.replace('entrar.html');
    }
  });
})();
