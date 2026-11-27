/* Camada de calor sobre Google Maps, sem a biblioteca visualization. */
window.AQHeatmapLayer = function(options = {}) {
  class HeatmapOverlay extends google.maps.OverlayView {
    constructor() {
      super();
      this.points = [];
      this.redraw = () => this.draw();
      this.radius = options.radius || 34;
      this.opacity = options.opacity ?? 0.85;
      this.setMap(options.map || null);
    }
    onAdd() {
      this.canvas = document.createElement('canvas');
      Object.assign(this.canvas.style, {position:'absolute', pointerEvents:'none', opacity:String(this.opacity)});
      this.getPanes().overlayLayer.appendChild(this.canvas);
      document.addEventListener('fullscreenchange', this.redraw);
      if (window.ResizeObserver) {
        this.resizeObserver = new ResizeObserver(this.redraw);
        this.resizeObserver.observe(this.getMap().getDiv());
      }
    }
    onRemove() {
      this.resizeObserver?.disconnect();
      document.removeEventListener('fullscreenchange', this.redraw);
      this.canvas?.remove();
      this.canvas = null;
    }
    setTheme() { this.draw(); }
    setData(points) {
      this.points = points || [];
      this.draw();
    }
    draw() {
      const map = this.getMap();
      const projection = this.getProjection();
      if (!this.canvas || !map || !projection) return;
      const {width, height} = map.getDiv().getBoundingClientRect();
      if (!width || !height) return;
      const center = projection.fromLatLngToDivPixel(map.getCenter());
      if (!center) return;
      const left = center.x - width / 2;
      const top = center.y - height / 2;
      this.canvas.style.left = `${left}px`;
      this.canvas.style.top = `${top}px`;
      this.canvas.width = Math.ceil(width);
      this.canvas.height = Math.ceil(height);
      const ctx = this.canvas.getContext('2d');
      if (!ctx) return;
      const zoom = map.getZoom();
      const radius = Number.isFinite(zoom)
        ? Math.max(8, Math.min(this.radius, this.radius * 2 ** ((zoom - 10) / 5)))
        : this.radius;
      const maxWeight = Math.max(1, ...this.points.map(p => Number(p.weight) || 1));
      for (const point of this.points) {
        const pixel = projection.fromLatLngToDivPixel(point.location);
        if (!pixel) continue;
        const x = pixel.x - left, y = pixel.y - top;
        if (x < -radius || y < -radius || x > width + radius || y > height + radius) continue;
        const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
        gradient.addColorStop(0, `rgba(0,0,0,${Math.min(0.85, 0.65 * (Number(point.weight) || 1) / maxWeight)})`);
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      const image = ctx.getImageData(0,0,this.canvas.width,this.canvas.height);
      const stops = [[254,240,138],[251,191,36],[249,115,22],[232,98,44],[220,38,38],[127,29,29]];
      for (let i=0; i<image.data.length; i+=4) {
        const alpha = image.data[i+3];
        if (!alpha) continue;
        const value = alpha / 255 * (stops.length-1);
        const index = Math.min(stops.length-2, Math.floor(value));
        const fraction = value-index;
        for (let c=0;c<3;c++) image.data[i+c] = Math.round(stops[index][c]*(1-fraction)+stops[index+1][c]*fraction);
      }
      ctx.putImageData(image,0,0);
    }
  }
  return new HeatmapOverlay();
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
    overlay?.setTheme(theme);
  };
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  apply();
};
