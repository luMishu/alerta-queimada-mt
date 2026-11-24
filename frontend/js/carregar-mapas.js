/* Carregamento do Google Maps. A chave fica em configuracao-mapas.js. */
(() => {
  const chave = String(window.AQ_GOOGLE_MAPS_API_KEY || "").trim();
  if (!chave || chave === "COLE_SUA_NOVA_CHAVE_AQUI") {
    window.AQ_GOOGLE_MAPS_CONFIG_ERROR = true;
    console.error("Configure a chave em js/configuracao-mapas.js.");
    return;
  }
  const formulario = !!document.getElementById("map");
  const pronto = () => {
    if (formulario && typeof window.initGoogleMaps === "function") window.initGoogleMaps();
    else window.dispatchEvent(new Event("aq-google-maps-ready"));
  };
  if (window.google?.maps) {
    pronto();
    return;
  }
  window.iniciarMapaDaPagina = pronto;
  const script = document.createElement("script");
  script.src =
    "https://maps.googleapis.com/maps/api/js?key=" +
    encodeURIComponent(chave) +
    "&loading=async" +
    (formulario ? "&libraries=places" : "") +
    "&callback=iniciarMapaDaPagina";
  script.async = true;
  script.onerror = () => {
    console.error("Não foi possível carregar o Google Maps.");
    document
      .querySelectorAll(".occurrence-map-status")
      .forEach(
        (aviso) =>
          (aviso.textContent =
            "Não foi possível carregar o mapa. Confira a conexão e a configuração da chave."),
      );
  };
  document.head.append(script);
})();
