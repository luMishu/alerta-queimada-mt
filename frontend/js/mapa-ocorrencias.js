/* HEATMAP LAYER */
/* Camada de calor tradicional desenhada sobre o Google Maps.
   Usa OverlayView próprio porque o HeatmapLayer oficial do Google foi desativado
   na API Maps JavaScript a partir da versão 3.65. */
window.AQHeatmapLayer = function (opcoes = {}) {
  const maps = window.google?.maps;
  if (!maps?.OverlayView) throw new Error("Google Maps ainda não foi carregado.");
  class TraditionalHeatmap extends maps.OverlayView {
    constructor() {
      super();
      this.points = [];
      this.canvas = null;
      this.ctx = null;
      this.theme =
        document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      this.frame = 0;
      this.opacity = Math.max(0.1, Math.min(1, Number(opcoes.opacity) || 0.88));
      this.radiusBase = Math.max(4, Number(opcoes.radiusPixels) || 26);
      this.setMap(opcoes.map || null);
    }
    onAdd() {
      this.canvas = document.createElement("canvas");
      this.canvas.className = "aq-traditional-heatmap";
      Object.assign(this.canvas.style, {
        position: "absolute",
        left: "0",
        top: "0",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        display: "block",
        maxWidth: "none",
        zIndex: "2",
      });
      // As panes acompanham o deslocamento e a tela cheia nativa do Google Maps.
      this.getPanes().overlayLayer.appendChild(this.canvas);
      this.ctx = this.canvas.getContext("2d");
      this.draw();
    }
    onRemove() {
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.canvas?.remove();
      this.canvas = null;
      this.ctx = null;
    }
    setData(pontos) {
      this.points = Array.isArray(pontos)
        ? pontos.filter((p) => {
            const lat = Number(p?.location?.lat?.() ?? p?.location?.lat);
            const lng = Number(p?.location?.lng?.() ?? p?.location?.lng);
            return (
              Number.isFinite(lat) &&
              Number.isFinite(lng) &&
              Math.abs(lat) <= 90 &&
              Math.abs(lng) <= 180
            );
          })
        : [];
      this.draw();
    }
    setTheme(tema) {
      this.theme = tema === "dark" ? "dark" : "light";
      this.draw();
    }
    draw() {
      if (!this.canvas || !this.ctx || !this.getMap() || !this.getProjection()) return;
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        const mapa = this.getMap();
        const projecao = this.getProjection();
        if (!mapa || !projecao || !this.canvas || !this.ctx) return;
        const mapDiv = mapa.getDiv();
        const fullscreen = document.fullscreenElement || document.webkitFullscreenElement;
        const viewport =
          fullscreen && (mapDiv.contains(fullscreen) || fullscreen.contains(mapDiv))
            ? fullscreen
            : mapDiv;
        const rect = viewport.getBoundingClientRect();
        const largura = Math.max(1, Math.round(rect.width));
        const altura = Math.max(1, Math.round(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (
          this.canvas.width !== Math.round(largura * dpr) ||
          this.canvas.height !== Math.round(altura * dpr)
        ) {
          this.canvas.width = Math.round(largura * dpr);
          this.canvas.height = Math.round(altura * dpr);
        }
        const centro = projecao.fromLatLngToDivPixel(mapa.getCenter());
        if (!centro) return;
        const origin = {
          x: centro.x - largura / 2,
          y: centro.y - altura / 2,
        };
        this.canvas.style.left = origin.x + "px";
        this.canvas.style.top = origin.y + "px";
        this.canvas.style.width = largura + "px";
        this.canvas.style.height = altura + "px";
        const ctx = this.ctx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, largura, altura);
        if (!this.points.length) return;
        const nivelZoom = Number(mapa.getZoom()) || 6;
        // Ao afastar o mapa, os focos encolhem em vez de cobrir municípios inteiros.
        const raio = Math.max(
          11,
          Math.min(34, this.radiusBase * Math.pow(2, (nivelZoom - 10) * 0.18)),
        );
        const paleta =
          this.theme === "dark"
            ? {
                red: "255,55,70",
                orange: "255,125,35",
                yellow: "255,220,65",
                green: "65,220,115",
                cyan: "35,205,220",
                blue: "45,130,255",
              }
            : {
                red: "220,25,35",
                orange: "255,105,20",
                yellow: "255,215,35",
                green: "35,180,75",
                cyan: "0,175,205",
                blue: "0,105,230",
              };

        // Coordenadas coincidentes são somadas para representar reincidência local.
        const grouped = new Map();
        for (const ponto of this.points) {
          const lat = Number(ponto.location.lat?.() ?? ponto.location.lat);
          const lng = Number(ponto.location.lng?.() ?? ponto.location.lng);
          const chave = `${lat.toFixed(5)},${lng.toFixed(5)}`;
          const peso = Math.max(0.35, Math.min(3, Number(ponto.weight) || 1));
          const old = grouped.get(chave);
          if (old) old.weight += peso;
          else
            grouped.set(chave, {
              lat,
              lng,
              weight: peso,
            });
        }

        // Composição aditiva cria áreas contínuas quando denúncias estão próximas.
        ctx.globalCompositeOperation = "lighter";
        for (const ponto of grouped.values()) {
          const pixel = projecao.fromLatLngToDivPixel(new maps.LatLng(ponto.lat, ponto.lng));
          if (!pixel) continue;
          const x = pixel.x - origin.x;
          const y = pixel.y - origin.y;
          const intensidade = Math.min(1.45, 0.78 + Math.sqrt(ponto.weight) * 0.22);
          const r = Math.min(
            42,
            raio * Math.min(1.18, 1 + Math.sqrt(Math.max(0, ponto.weight - 1)) * 0.13),
          );
          if (x < -r || y < -r || x > largura + r || y > altura + r) continue;
          const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
          gradient.addColorStop(0.0, `rgba(${paleta.red},${Math.min(0.94, 0.78 * intensidade)})`);
          gradient.addColorStop(
            0.2,
            `rgba(${paleta.orange},${Math.min(0.78, 0.66 * intensidade)})`,
          );
          gradient.addColorStop(
            0.42,
            `rgba(${paleta.yellow},${Math.min(0.58, 0.48 * intensidade)})`,
          );
          gradient.addColorStop(
            0.64,
            `rgba(${paleta.green},${Math.min(0.38, 0.31 * intensidade)})`,
          );
          gradient.addColorStop(0.82, `rgba(${paleta.cyan},${Math.min(0.2, 0.16 * intensidade)})`);
          gradient.addColorStop(1.0, `rgba(${paleta.blue},0)`);
          ctx.globalAlpha = this.opacity;
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      });
    }
  }
  return new TraditionalHeatmap();
};
/* MAPA OCORRENCIAS */
/* Mapa de ocorrências: Google Maps como base e OverlayView próprio para densidade. */
window.AQOccurrenceMap = (() => {
  const instances = new Map();
  const municipios = {
    cuiaba: [-15.6, -56.1],
    "varzea grande": [-15.65, -56.13],
    rondonopolis: [-16.47, -54.63],
    sinop: [-11.86, -55.5],
    "tangara da serra": [-14.62, -57.49],
    caceres: [-16.07, -57.68],
    sorriso: [-12.54, -55.71],
    "lucas do rio verde": [-13.05, -55.91],
    "barra do garcas": [-15.89, -52.26],
    "primavera do leste": [-15.55, -54.28],
    "alta floresta": [-9.87, -56.08],
    colider: [-10.81, -55.45],
    juina: [-11.42, -58.76],
    "pontes e lacerda": [-15.22, -59.33],
    "nova mutum": [-13.83, -56.07],
    "campo verde": [-15.54, -55.16],
    confresa: [-10.64, -51.57],
    "agua boa": [-14.05, -52.16],
    "chapada dos guimaraes": [-15.46, -55.75],
  };
  const weights = {
    pequeno: 0.5,
    medio: 1,
    grande: 1.6,
    "muito-grande": 2.2,
  };
  const darkMapStyle = [
    {
      elementType: "geometry",
      stylers: [
        {
          color: "#202832",
        },
      ],
    },
    {
      elementType: "labels.text.stroke",
      stylers: [
        {
          color: "#202832",
        },
      ],
    },
    {
      elementType: "labels.text.fill",
      stylers: [
        {
          color: "#c5d0dc",
        },
      ],
    },
    {
      featureType: "administrative",
      elementType: "geometry",
      stylers: [
        {
          color: "#465362",
        },
      ],
    },
    {
      featureType: "road",
      elementType: "geometry",
      stylers: [
        {
          color: "#394654",
        },
      ],
    },
    {
      featureType: "road",
      elementType: "geometry.stroke",
      stylers: [
        {
          color: "#26313c",
        },
      ],
    },
    {
      featureType: "water",
      elementType: "geometry",
      stylers: [
        {
          color: "#111b27",
        },
      ],
    },
    {
      featureType: "poi",
      elementType: "geometry",
      stylers: [
        {
          color: "#293642",
        },
      ],
    },
  ];
  const normalizar = (v) =>
    String(v || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s*[-/]\s*mt$/, "");
  function pontos(registros, includeMunicipal = true) {
    const resultado = [];
    for (const denuncia of registros) {
      const c = denuncia.endereco?.coordenadas;
      let lat = null,
        lng = null,
        aproximado = false;
      if (
        c &&
        c.latitude != null &&
        c.longitude != null &&
        String(c.latitude).trim() !== "" &&
        String(c.longitude).trim() !== "" &&
        Number.isFinite(Number(c.latitude)) &&
        Number.isFinite(Number(c.longitude)) &&
        Math.abs(Number(c.latitude)) <= 90 &&
        Math.abs(Number(c.longitude)) <= 180
      ) {
        lat = Number(c.latitude);
        lng = Number(c.longitude);
      } else if (
        includeMunicipal &&
        (!denuncia.endereco?.uf || denuncia.endereco.uf.toUpperCase() === "MT")
      ) {
        const municipioLocal = municipios[normalizar(denuncia.endereco?.municipio)];
        if (municipioLocal) {
          [lat, lng] = municipioLocal;
          aproximado = true;
        }
      }
      if (lat !== null)
        resultado.push({
          report: denuncia,
          lat,
          lng,
          approximate: aproximado,
          weight: weights[denuncia.gravidade] || 1,
        });
    }
    return resultado;
  }
  function criar({ id = "heatmap", countId = "mapCount", onSelect = () => {} } = {}) {
    const recipiente = document.getElementById(id);
    if (!recipiente) return null;
    if (instances.has(id)) return instances.get(id);
    const card = recipiente.closest(".map-card") || recipiente.parentElement;
    const tools = document.createElement("div");
    tools.className = "occurrence-map-tools";
    const rotulo = document.createElement("label");
    const approx = document.createElement("input");
    approx.type = "checkbox";
    approx.checked = true;
    rotulo.append(approx, document.createTextNode("Incluir referências aproximadas por município"));
    const fit = document.createElement("button");
    fit.type = "button";
    fit.className = "map-fit-button";
    fit.textContent = "Enquadrar pontos";
    tools.append(rotulo, fit);
    recipiente.before(tools);
    const situacao = document.createElement("p");
    situacao.className = "occurrence-map-status";
    situacao.setAttribute("role", "status");
    situacao.setAttribute("aria-live", "polite");
    recipiente.after(situacao);
    let mapa = null,
      heat = null,
      registros = [],
      atual = [],
      marcadores = [];
    let modo = card.querySelector(".map-view-btn.active")?.dataset.view || "heat";
    let pendingFit = true,
      lastSignature = "",
      resizeTimer = 0,
      stopped = false;
    let infoWindow = null,
      resizeObserver = null,
      panelObserver = null;
    function resumo() {
      atual = pontos(registros, approx.checked);
      const exato = atual.filter((p) => !p.approximate).length;
      const rough = atual.length - exato;
      const faltantes = registros.length - atual.length;
      const counter = document.getElementById(countId);
      if (counter)
        counter.textContent = `${exato} com coordenadas · ${rough} aprox. por município · ${faltantes} sem ponto`;
      situacao.textContent = !registros.length
        ? "Nenhuma denúncia no recorte selecionado."
        : !atual.length
          ? "Não há pontos para este recorte. Informe coordenadas ou habilite referências de municípios conhecidos."
          : `${atual.length} denúncia(s) representada(s). Referências municipais indicam o centro aproximado da cidade, não o endereço exato.`;
    }
    function enquadrarPontos() {
      if (!mapa) return;
      if (!atual.length) {
        mapa.setCenter({
          lat: -12.64,
          lng: -55.42,
        });
        mapa.setZoom(6);
        return;
      }
      if (atual.length === 1) {
        mapa.setCenter({
          lat: atual[0].lat,
          lng: atual[0].lng,
        });
        mapa.setZoom(atual[0].approximate ? 10 : 14);
        return;
      }
      const limites = new google.maps.LatLngBounds();
      atual.forEach((p) =>
        limites.extend({
          lat: p.lat,
          lng: p.lng,
        }),
      );
      mapa.fitBounds(limites, 42);
      google.maps.event.addListenerOnce(mapa, "bounds_changed", () => {
        if (mapa.getZoom() > 14) mapa.setZoom(14);
      });
    }
    function limparMarcadores() {
      marcadores.forEach((marcador) => marcador.setMap(null));
      marcadores = [];
    }
    function desenhar() {
      resumo();
      if (!mapa || !heat) return;
      heat.setData(
        atual.map((p) => ({
          location: new google.maps.LatLng(p.lat, p.lng),
          weight: p.weight,
        })),
      );
      limparMarcadores();
      if (modo === "markers") {
        atual.forEach((ponto) => {
          const marcador = new google.maps.Marker({
            map: mapa,
            position: {
              lat: ponto.lat,
              lng: ponto.lng,
            },
            title: ponto.report.endereco?.municipio || "Ocorrência",
            opacity: ponto.approximate ? 0.65 : 1,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: ponto.approximate ? 7 : 6,
              fillColor: ponto.approximate ? "#e69a43" : "#c44725",
              fillOpacity: 0.95,
              strokeColor: "#ffffff",
              strokeWeight: 2,
            },
          });
          const conteudo = document.createElement("div");
          conteudo.className = "aq-map-info";
          const titulo = document.createElement("strong");
          titulo.textContent = ponto.report.endereco?.municipio || "Ocorrência";
          const detail = document.createElement("p");
          detail.textContent = ponto.approximate
            ? "Referência municipal aproximada"
            : "Coordenadas informadas na denúncia";
          conteudo.append(titulo, detail);
          marcador.addListener("click", () => {
            infoWindow.setContent(conteudo);
            infoWindow.open({
              map: mapa,
              anchor: marcador,
            });
            if (ponto.report.protocolo) onSelect(ponto.report.protocolo);
          });
          marcadores.push(marcador);
        });
        heat.setMap(null);
      } else {
        heat.setMap(mapa);
      }
      if (pendingFit) {
        enquadrarPontos();
        pendingFit = false;
      }
    }
    function visivel() {
      const r = recipiente.getBoundingClientRect();
      return r.width > 100 && r.height > 100 && !recipiente.closest("[hidden]");
    }
    function aplicarTema(tema = document.documentElement.getAttribute("data-theme")) {
      const dark = tema === "dark";
      if (mapa)
        mapa.setOptions({
          styles: dark ? darkMapStyle : null,
        });
      heat?.setTheme(dark ? "dark" : "light");
    }
    function inicializar() {
      if (stopped || mapa || !visivel()) return;
      if (window.AQ_GOOGLE_MAPS_CONFIG_ERROR) {
        situacao.textContent =
          "Configure uma nova chave em js/configuracao-mapas.js para carregar o Google Maps.";
        return;
      }
      if (!window.google?.maps?.Map || !window.AQHeatmapLayer) {
        situacao.textContent = "Carregando Google Maps…";
        return;
      }
      try {
        mapa = new google.maps.Map(recipiente, {
          center: {
            lat: -12.64,
            lng: -55.42,
          },
          zoom: 6,
          mapTypeId: "roadmap",
          styles:
            document.documentElement.getAttribute("data-theme") === "dark" ? darkMapStyle : null,
          backgroundColor:
            document.documentElement.getAttribute("data-theme") === "dark" ? "#202832" : "#ebe9e1",
          streetViewControl: false,
          mapTypeControl: true,
          fullscreenControl: true,
          clickableIcons: false,
          gestureHandling: "greedy",
        });
        infoWindow = new google.maps.InfoWindow();
        heat = AQHeatmapLayer({
          map: mapa,
          radiusPixels: 26,
          opacity: 0.88,
        });
        heat.setTheme(
          document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
        );
        mapa.addListener("idle", () => heat?.draw());
        mapa.addListener("zoom_changed", () => heat?.draw());
        mapa.addListener("drag", () => heat?.draw());
        desenhar();
        google.maps.event.addListenerOnce(mapa, "idle", () =>
          google.maps.event.trigger(mapa, "resize"),
        );
      } catch (erro) {
        console.error("Falha ao iniciar Google Maps:", erro);
        situacao.textContent =
          "Não foi possível iniciar o Google Maps. Confira a chave, o faturamento e as APIs habilitadas no Google Cloud.";
      }
    }
    function resize() {
      if (stopped || !visivel()) return;
      if (!mapa) {
        inicializar();
        return;
      }
      google.maps.event.trigger(mapa, "resize");
      heat?.draw();
      if (pendingFit) {
        enquadrarPontos();
        pendingFit = false;
      }
    }
    const agendar = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    };
    approx.addEventListener("change", () => {
      pendingFit = true;
      desenhar();
      agendar();
    });
    fit.addEventListener("click", () => {
      pendingFit = true;
      if (!mapa) inicializar();
      else {
        enquadrarPontos();
        pendingFit = false;
      }
    });
    card.querySelectorAll(".map-view-btn").forEach((botao) => {
      botao.addEventListener("click", () => {
        modo = botao.dataset.view === "markers" ? "markers" : "heat";
        card.querySelectorAll(".map-view-btn").forEach((b) => {
          b.classList.toggle("active", b === botao);
          b.setAttribute("aria-pressed", String(b === botao));
        });
        desenhar();
        agendar();
      });
    });
    resizeObserver = window.ResizeObserver ? new ResizeObserver(agendar) : null;
    resizeObserver?.observe(recipiente);
    const painel = recipiente.closest('[role="tabpanel"]');
    panelObserver = painel ? new MutationObserver(agendar) : null;
    panelObserver?.observe(painel, {
      attributes: true,
      attributeFilter: ["hidden", "style", "class"],
    });
    const collapse = document.getElementById("toggleMap");
    if (collapse)
      collapse.onclick = () => {
        card.classList.toggle("collapsed");
        collapse.setAttribute("aria-expanded", String(!card.classList.contains("collapsed")));
        setTimeout(agendar, 350);
      };
    document.addEventListener("fullscreenchange", agendar);
    document.addEventListener("webkitfullscreenchange", agendar);
    window.visualViewport?.addEventListener("resize", agendar);
    window.addEventListener("resize", agendar);
    window.addEventListener("aq-panel-visible", agendar);
    window.addEventListener("aq-google-maps-ready", agendar);
    const themeChanged = (evento) =>
      aplicarTema(evento?.detail?.theme || document.documentElement.getAttribute("data-theme"));
    document.addEventListener("aq:theme", themeChanged);
    const storageChanged = (evento) => {
      if (evento.key === "theme")
        themeChanged({
          detail: {
            theme: evento.newValue,
          },
        });
    };
    window.addEventListener("storage", storageChanged);
    const api = {
      setRecords(proximo) {
        registros = Array.isArray(proximo) ? proximo : [];
        const signature = registros
          .map((r) =>
            [
              r.protocolo,
              r.endereco?.coordenadas?.latitude,
              r.endereco?.coordenadas?.longitude,
              r.endereco?.municipio,
            ].join("|"),
          )
          .join(";");
        if (signature !== lastSignature) pendingFit = true;
        lastSignature = signature;
        if (mapa) desenhar();
        else resumo();
        agendar();
      },
      invalidate: agendar,
      getState: () => ({
        initialized: !!mapa,
        mode: modo,
        total: registros.length,
        plotted: atual.length,
        exact: atual.filter((p) => !p.approximate).length,
        approximate: atual.filter((p) => p.approximate).length,
      }),
      destroy() {
        stopped = true;
        clearTimeout(resizeTimer);
        resizeObserver?.disconnect();
        panelObserver?.disconnect();
        limparMarcadores();
        heat?.setMap(null);
        if (mapa) google.maps.event.clearInstanceListeners(mapa);
        mapa = null;
        tools.remove();
        situacao.remove();
        document.removeEventListener("fullscreenchange", agendar);
        document.removeEventListener("webkitfullscreenchange", agendar);
        window.visualViewport?.removeEventListener("resize", agendar);
        window.removeEventListener("resize", agendar);
        window.removeEventListener("aq-panel-visible", agendar);
        window.removeEventListener("aq-google-maps-ready", agendar);
        document.removeEventListener("aq:theme", themeChanged);
        window.removeEventListener("storage", storageChanged);
        instances.delete(id);
      },
    };
    instances.set(id, api);
    resumo();
    agendar();
    return api;
  }
  return {
    create: criar,
    points: pontos,
    instances,
  };
})();
