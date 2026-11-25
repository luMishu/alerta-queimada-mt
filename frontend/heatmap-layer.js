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
      this.redraw = () => this.draw();
      document.addEventListener("fullscreenchange", this.redraw);
      document.addEventListener("webkitfullscreenchange", this.redraw);
      if (window.ResizeObserver) {
        this.resizeObserver = new ResizeObserver(this.redraw);
        this.resizeObserver.observe(this.getMap().getDiv());
      }
      this.draw();
    }
    onRemove() {
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.resizeObserver?.disconnect();
      document.removeEventListener("fullscreenchange", this.redraw);
      document.removeEventListener("webkitfullscreenchange", this.redraw);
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
        const paleta = this.theme === "dark"
          ? ["220,32,25", "255,80,22", "255,139,35", "255,185,58"]
          : ["187,34,18", "229,62,12", "242,105,22", "255,153,48"];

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

        // Mantém a saturação dos focos mesmo quando várias ocorrências se sobrepõem.
        ctx.globalCompositeOperation = "source-over";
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
          gradient.addColorStop(0, `rgba(${paleta[0]},${Math.min(0.94, 0.78 * intensidade)})`);
          gradient.addColorStop(0.28, `rgba(${paleta[1]},${Math.min(0.82, 0.68 * intensidade)})`);
          gradient.addColorStop(0.58, `rgba(${paleta[2]},${Math.min(0.62, 0.49 * intensidade)})`);
          gradient.addColorStop(0.85, `rgba(${paleta[3]},${Math.min(0.25, 0.19 * intensidade)})`);
          gradient.addColorStop(1, `rgba(${paleta[3]},0)`);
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

window.AQHeatmapLayer.bindTheme = function(map, overlay) {
  const darkStyles = [
    { elementType: 'geometry', stylers: [{ color: '#202832' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#202832' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#c5d0dc' }] },
    { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#465362' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#394654' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#26313c' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#111b27' }] },
    { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#293642' }] },
  ];
  const lightStyles = [
    { elementType: 'geometry', stylers: [{ color: '#f4e3d2' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#ece0c6' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#fff3e4' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#b9d2d8' }] },
  ];
  const root = document.documentElement;
  const apply = () => {
    const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
    map.setOptions({ styles: theme === 'dark' ? darkStyles : lightStyles });
    overlay.setTheme(theme);
  };
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  apply();
};
