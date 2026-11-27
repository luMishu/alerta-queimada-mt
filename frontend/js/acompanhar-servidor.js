AQ.authReady.then(() => {
  document.querySelector('main').hidden = false;
  window.lucide?.createIcons();
}).catch(() => {});
