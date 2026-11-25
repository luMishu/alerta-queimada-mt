(function () {
  'use strict';
  const AQ = window.AQ = window.AQ || {};
  const config = window.FIRE_FORCE_SUPABASE;
  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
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
    if (code === 'weak_password') return 'A senha precisa ter pelo menos 8 caracteres. Escolha uma senha forte e diferente das anteriores.';
    if (code === 'same_password') return 'A nova senha deve ser diferente da senha atual.';
    if (code === 'reauthentication_needed') return 'Confirme seu acesso novamente antes de alterar a senha.';
    if (/sending.*email|smtp/i.test(text)) return 'O provedor não conseguiu enviar o e-mail. Contate o administrador para verificar o SMTP.';
    if (code === 'email_not_confirmed') return 'Confirme seu e-mail com o código recebido antes de entrar.';
    if (code === 'invalid_credentials') return 'E-mail ou senha incorretos.';
    if (/rate|too many|seconds/i.test(text)) return 'Muitas solicitações. Aguarde um minuto e tente novamente.';
    if (/otp|token.*expired/i.test(text)) return 'Código inválido ou expirado. Confira o e-mail ou peça outro código.';
    if (/email_address_not_authorized|email.*not.*allowed|email.*not.*authorized/i.test(code + text)) return 'O envio de e-mail precisa ser liberado pelo administrador no SMTP do Supabase.';
    if (/fetch|network/i.test(text)) return 'Não foi possível conectar. Confira a internet e tente novamente.';
    if (/signup_disabled/i.test(code)) return 'Novos cadastros estão temporariamente indisponíveis.';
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
      if (error) throw error;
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
