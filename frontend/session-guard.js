/* Verifica a identidade no servidor antes de executar páginas protegidas. */
(function () {
  'use strict';
  const segmento = location.pathname.split('/').pop() || 'index';
  const page = segmento.endsWith('.html') ? segmento : segmento + '.html';
  const roles = { 'minhas-denuncias.html': ['cidadao'], 'painel-admin.html': ['admin'], 'painel-bombeiro.html': ['bombeiro'] };
  const paineis = { admin: 'painel-admin.html', bombeiro: 'painel-bombeiro.html' };
  const somentePainel = new Set(['index.html', 'denuncia.html', 'acompanhar.html', ...Object.keys(roles)]);
  function painelDoPerfil(profile) {
    const painel = paineis[profile?.perfil];
    return painel && somentePainel.has(page) && page !== painel ? painel : null;
  }
  const formularioPublico = ['index.html', 'denuncia.html'].includes(page);
  // O cache de perfil serve aqui só para impedir o uso do formulário por
  // uma conta operacional conhecida. A autorização online segue no servidor.
  const perfilOffline = () => {
    if (localStorage.getItem('admin') || localStorage.getItem('operador')) {
      throw Error('Conecte-se para acessar o painel da sua conta.');
    }
    return null;
  };
  const sessao = formularioPublico && navigator.onLine === false
    ? Promise.resolve().then(perfilOffline) : AQ.auth.refresh();
  AQ.authReady = sessao.then(profile => {
    document.documentElement.dataset.podeDenunciar = String(!profile || profile.perfil === 'cidadao');
    const painel = page === 'acompanhar.html' && profile?.perfil === 'cidadao'
      ? 'minhas-denuncias.html'
      : painelDoPerfil(profile);
    if (painel) {
      location.replace(painel);
      throw Object.assign(Error('Acesso redirecionado ao painel do perfil.'), { code: 'painel_do_perfil' });
    }
    if (roles[page] && (!profile || !roles[page].includes(profile.perfil))) {
      location.replace('entrar.html?motivo=expirado');
      throw Error('Entre com uma conta autorizada para acessar esta página.');
    }
    return profile;
  });
  // Evita rejeição não tratada enquanto os scripts do body ainda carregam.
  AQ.authReady.catch(() => {});
  if (roles[page]) {
    let checking = false;
    const check = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const profile = await AQ.auth.refresh();
        const painel = painelDoPerfil(profile);
        if (painel) location.replace(painel);
        else if (!profile || !roles[page].includes(profile.perfil)) location.replace('entrar.html?motivo=expirado');
      } catch (_) { location.replace('entrar.html?motivo=expirado'); }
      finally { checking = false; }
    };
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
  }
})();
