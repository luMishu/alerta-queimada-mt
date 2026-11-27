/* Verifica a identidade no servidor antes de executar páginas protegidas. */
(function () {
  'use strict';
  const page = location.pathname.split('/').pop();
  const roles = { 'minhas-denuncias.html': ['cidadao'], 'painel-admin.html': ['admin'], 'painel-bombeiro.html': ['bombeiro', 'admin'] };
  AQ.authReady = AQ.auth.refresh().then(profile => {
    const painel = { admin: 'painel-admin.html', bombeiro: 'painel-bombeiro.html' }[profile?.perfil];
    document.documentElement.dataset.podeDenunciar = String(!profile || profile.perfil === "cidadao");
    if (page === 'denuncia.html' && painel) {
      location.replace(painel);
      throw Object.assign(Error('A página de denúncia é exclusiva de cidadãos.'), { code: 'denuncia_restrita' });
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
        if (!profile || !roles[page].includes(profile.perfil)) location.replace('entrar.html?motivo=expirado');
      } catch (_) { location.replace('entrar.html?motivo=expirado'); }
      finally { checking = false; }
    };
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
  }
})();
