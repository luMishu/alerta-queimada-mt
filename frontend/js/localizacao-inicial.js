/* Consulta única ao entrar; só o botão do formulário usa a posição na denúncia. */
(() => {
  const KEY = "aq_initial_location",
    ATTEMPT = "aq_location_attempt",
    TTL = 5 * 60 * 1000;
  let cached = null,
    inFlight = null;
  function ler() {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || "null");
    } catch {
      return null;
    }
  }
  function valido(p) {
    return (
      p &&
      Number.isFinite(p.latitude) &&
      Math.abs(p.latitude) <= 90 &&
      Number.isFinite(p.longitude) &&
      Math.abs(p.longitude) <= 180 &&
      Number.isFinite(p.savedAt) &&
      Date.now() - p.savedAt >= 0 &&
      Date.now() - p.savedAt < TTL
    );
  }
  function getCached() {
    if (!valido(cached)) cached = ler();
    return valido(cached) ? cached : null;
  }
  function mensagem(texto) {
    const el = document.getElementById("initialLocationStatus");
    if (el) el.textContent = texto;
  }
  function pronto(p) {
    mensagem(
      `Localização encontrada${Number.isFinite(p.accuracy) ? ` (precisão aproximada de ${Math.round(p.accuracy)} m)` : ""}. Use-a no formulário somente se estiver no local da ocorrência.`,
    );
    const botao = document.getElementById("gpsBtn");
    if (botao) botao.textContent = "Usar localização encontrada para esta ocorrência";
  }
  function requisicao({ automatic = false } = {}) {
    const existing = getCached();
    if (existing) {
      pronto(existing);
      return Promise.resolve(existing);
    }
    if (inFlight) return inFlight;
    if (!navigator.geolocation || !window.isSecureContext) {
      mensagem(
        "Localização automática indisponível. Você pode informar o endereço ou marcar o mapa.",
      );
      return Promise.reject(Error("unavailable"));
    }
    let attempted = false;
    try {
      attempted = sessionStorage.getItem(ATTEMPT) === "1";
    } catch {}
    if (automatic && attempted) {
      mensagem("Você pode informar o endereço, marcar o mapa ou tentar o botão de GPS.");
      return Promise.resolve(null);
    }
    try {
      sessionStorage.setItem(ATTEMPT, "1");
    } catch {}
    mensagem(
      "Se permitir no navegador, sua localização será usada para facilitar o preenchimento. Você também pode informar o endereço manualmente.",
    );
    inFlight = new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const p = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            savedAt: Date.now(),
          };
          if (!valido(p)) {
            mensagem(
              "Não foi possível obter uma posição válida. Informe o endereço ou marque o mapa.",
            );
            reject(Error("invalid"));
            return;
          }
          cached = p;
          try {
            sessionStorage.setItem(KEY, JSON.stringify(p));
          } catch {}
          pronto(p);
          resolve(p);
        },
        (erro) => {
          mensagem(
            erro.code === 1
              ? "Você não permitiu a localização. Continue normalmente pelo endereço ou mapa."
              : "Não foi possível obter sua localização agora. Continue pelo endereço ou mapa.",
          );
          reject(erro);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        },
      ),
    ).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }
  window.AQLocation = {
    getCached,
    request: requisicao,
  };
  requisicao({
    automatic: true,
  }).catch(() => {});
})();
