const trackingNav = document.getElementById('mainNav');
const trackingMenu = document.getElementById('menuBtn');
trackingMenu.onclick = () => {
  trackingMenu.setAttribute('aria-expanded', String(trackingNav.classList.toggle('open')));
};

window.lucide?.createIcons();
AQ.authReady.then(profile => {
  if (profile?.perfil !== 'cidadao') return;
  const link = document.getElementById('trackingAccountLink');
  link.href = 'minhas-denuncias.html';
  link.textContent = 'Ver minhas denúncias';
}).catch(() => {});
