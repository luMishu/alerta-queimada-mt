(async function () {
try { await AQ.authReady; } catch (error) {
  if (error.code === "painel_do_perfil") return;
  const box = document.createElement("p"); box.setAttribute("role", "alert");
  box.textContent = AQ.auth.message(error); document.body.prepend(box); return;
}
lucide.createIcons();

const htmlEl        = document.documentElement;
const toast         = document.getElementById("toast");
const mainNav       = document.getElementById("mainNav");
const menuBtn       = document.getElementById("menuBtn");
const reportForm    = document.getElementById("reportForm");
const gpsBtn        = document.getElementById("gpsBtn");
const cancelBtn     = document.getElementById("cancelBtn");
const mediaInput    = document.getElementById("media");
const locationSearch= document.getElementById("locationSearch");
const coordReadout  = document.getElementById("coordReadout");
const clearMarkerBtn= document.getElementById("clearMarkerBtn");
const centerMTBtn   = document.getElementById("centerMTBtn");
const navUserSlot   = document.getElementById("navUserSlot");
const latReadout    = document.getElementById("latReadout");
const lngReadout    = document.getElementById("lngReadout");

const streetType   = document.getElementById("streetType");
const streetName   = document.getElementById("streetName");
const streetNumber = document.getElementById("streetNumber");
const neighborhood = document.getElementById("neighborhood");
const city         = document.getElementById("city");
const reference    = document.getElementById("reference");

const descriptionInput = document.getElementById("description");
const charCounter      = document.getElementById("charCounter");
const descriptionField = document.getElementById("descriptionField");
const MAX_DESC         = 300;

const riskBlock     = document.getElementById("riskBlock");
const linkGroup     = document.getElementById("linkGroup");
const loginInfoBox  = document.getElementById("loginInfoBox");
const loggedInfoBox = document.getElementById("loggedInfoBox");
const loggedEmail   = document.getElementById("loggedEmail");
const lgpdConsent   = document.getElementById("lgpdConsent");
const lgpdError     = document.getElementById("lgpdError");

const currentUser = AQ.auth.current;
if (currentUser && currentUser.perfil !== "cidadao") return;
reportForm.hidden = false;
const audio = window.FFAudio;
await audio?.ready;
if (audio?.draftFiles().length && typeof DataTransfer !== "undefined") {
  const transfer = new DataTransfer();
  for (const file of audio.draftFiles()) transfer.items.add(file);
  mediaInput.files = transfer.files;
}
let linkChoice = currentUser ? "acompanhar" : "anonima";

const FORM_DRAFT_KEY = "denuncia_draft";
const DRAFT_TTL_MS = 30 * 60 * 1000;

function showToast(msg){
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}
AQ.configurarAcessoBombeiros(showToast);

function closeMenu(){
  mainNav.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
}
menuBtn.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
});
mainNav.querySelectorAll("a").forEach(a => a.addEventListener("click", closeMenu));
window.addEventListener("resize", () => { if(window.innerWidth > 800) closeMenu(); });

function renderNavUser(){
  if(!currentUser && navUserSlot){
    navUserSlot.innerHTML = `<a href="entrar.html" class="btn btn-outline">Entrar</a>`;
  }
  lucide.createIcons();
}
renderNavUser();

const reportUf = document.getElementById("reportUf");
AQ.prefillCidades?.(reportUf, city);

function setupSingleChips(containerId, errorId){
  const container = document.getElementById(containerId);
  if(!container) return;
  container.querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
      container.querySelectorAll(".chip").forEach(option => {
        option.classList.toggle("active", option === chip);
        if (errorId) option.setAttribute("aria-pressed", String(option === chip));
      });
      if (errorId) {
        container.classList.remove("error");
        document.getElementById(errorId).classList.remove("show");
      }
    });
  });
}
setupSingleChips("typeChips");
setupSingleChips("severityChips", "severityError");

function setupRadioGroup(groupId, onChange){
  const group = document.getElementById(groupId);
  if(!group) return;
  group.querySelectorAll(".radio-pill").forEach(pill => {
    pill.addEventListener("click", () => {
      group.querySelectorAll(".radio-pill").forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      if(onChange) onChange(pill.dataset.value);
    });
  });
}
let riskChoice = null;
let mapPronto = false;
let pendingCoords = null;
let pendingAddressFill = false;
let rascunhoJaRestaurado = false;

function aplicarCoordenadasPendentes(){
  if(!pendingCoords || !mapPronto || !map || !window.google || !window.google.maps) return;
  try {
    setMarker(pendingCoords.latitude, pendingCoords.longitude, { fillInput: false, reverse: pendingAddressFill, overwrite: pendingAddressFill });
    map.setCenter({ lat: pendingCoords.latitude, lng: pendingCoords.longitude });
    map.setZoom(15);
  } catch (e) {   }
  pendingCoords = null;
  pendingAddressFill = false;
}
setupRadioGroup("riskGroup", (val) => {
  riskChoice = val;
  riskBlock.classList.toggle("has-risk", val === "sim");
  document.getElementById("riskError").classList.remove("show");
});

setupRadioGroup("situationGroup", () => {
  document.getElementById("situationError").classList.remove("show");
});
setupRadioGroup("teamGroup", () => {
  document.getElementById("teamError").classList.remove("show");
});

setupRadioGroup("linkGroup", (val) => {
  linkChoice = val;
  if(!currentUser){
    loginInfoBox.style.display = "flex";
    loggedInfoBox.style.display = "none";
    loginInfoBox.querySelector("span").innerHTML = val !== "anonima"
      ? 'Para acompanhar com conta, você precisa estar logado. <a href="#" class="js-ir-login">Entrar</a> ou <a href="#" class="js-ir-login">criar conta</a>. '
      : 'Sua denúncia será <strong>anônima</strong>. Após enviar, você poderá escolher acompanhar com uma conta.';

    loginInfoBox.querySelectorAll(".js-ir-login").forEach(a => {
      a.addEventListener("click", async (e) => {
        e.preventDefault();
        if (!await salvarRascunhoCompleto()) return;
        showToast("Seus dados foram salvos. Faça login para continuar.");
        window.location.href = "entrar.html?redirect=denuncia&motivo=acompanhar";
      });
    });
  } else {
    if(val !== "anonima"){
      loggedInfoBox.style.display = "flex";
      loginInfoBox.style.display = "none";
    } else {
      loggedInfoBox.style.display = "none";
      loginInfoBox.style.display = "flex";
      loginInfoBox.querySelector("span").innerHTML = 'Sua denúncia será <strong>anônima</strong>, mesmo você estando logado.';
    }
  }
});

const proximityGrid = document.getElementById("proximityGrid");
if(proximityGrid){
  proximityGrid.querySelectorAll(".check-item").forEach(item => {
    item.addEventListener("click", () => item.classList.toggle("checked"));
  });
}

lgpdConsent.addEventListener("change", () => {
  if(lgpdConsent.checked) lgpdError.style.display = "none";
});

if(currentUser){
  document.querySelectorAll("#linkGroup .radio-pill").forEach(p => {
    p.classList.toggle("active", p.dataset.value === "acompanhar");
  });
  loggedEmail.textContent = currentUser.email;
  loggedInfoBox.style.display = "flex";
  loginInfoBox.style.display = "none";
  linkChoice = "acompanhar";
}

function updateCharCounter(){
  const len = descriptionInput.value.length;
  charCounter.textContent = `${len} / ${MAX_DESC}`;
  charCounter.classList.remove("warning", "ok");
  if(len === 0) return;
  if(len > MAX_DESC) charCounter.classList.add("warning");
  else charCounter.classList.add("ok");
}
descriptionInput.addEventListener("input", () => {
  updateCharCounter();
  if(descriptionInput.value.trim() && descriptionInput.value.length <= MAX_DESC) clearError(descriptionField);
});
updateCharCounter();

const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM   = 6;
let map, geocoder, autocomplete, marker;

/* Mesma área aceita pelo servidor (supabase/functions/denuncias/validation.mjs):
   um ponto fora dela é recusado no envio, então avisamos antes. */
const MT_LIMITES = { sul: -18.1, norte: -7.3, oeste: -61.7, leste: -50.2 };
const dentroDeMT = (lat, lng) => lat >= MT_LIMITES.sul && lat <= MT_LIMITES.norte
  && lng >= MT_LIMITES.oeste && lng <= MT_LIMITES.leste;
const mapError = document.getElementById("mapError");
function conferirPontoMT(lat, lng){
  const fora = lat != null && !dentroDeMT(lat, lng);
  mapError.textContent = fora
    ? "Esse ponto fica fora de Mato Grosso. Marque no mapa o local do fogo, dentro de MT, ou toque em Remover marcação."
    : "";
  mapError.classList.toggle("show", fora);
  return !fora;
}

/* Restaura o rascunho (se houver) imediatamente, sem depender do Google
   Maps ter carregado — assim os campos de texto/seleção voltam mesmo que
   o mapa demore, falhe ou nunca chame o callback. Só a coordenada do
   marcador (se existir) fica pendente até o mapa ficar pronto.
   IMPORTANTE: isso só pode rodar depois que "map" (acima) já foi
   declarado com let — chamar antes disso lança ReferenceError (TDZ)
   e a restauração falha silenciosamente. */
(function restaurarRascunhoInicial(){
  const restaurou = restaurarRascunho();
  if(restaurou) showToast("Rascunho restaurado. Continue de onde parou.");
})();

const fireIconSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="40" height="52" viewBox="0 0 40 52">
    <path d="M20 0C9 0 0 9 0 20c0 14 20 32 20 32s20-18 20-32C40 9 31 0 20 0z" fill="#e8622c"/>
    <circle cx="20" cy="20" r="10" fill="#ffffff"/>
    <text x="20" y="26" text-anchor="middle" font-size="14">🔥</text>
  </svg>`;

window.initApp = initApp;
const mapaElemento = document.getElementById("map");
let scriptMapa;
function carregarMapa() {
  if (scriptMapa || !mapaElemento.dataset.mapaSrc) return;
  if (!navigator.onLine) {
    mapaElemento.textContent = "Mapa indisponível sem internet. Use o GPS ou informe o endereço manualmente.";
    return;
  }
  observadorMapa?.disconnect();
  window.initGoogleMaps = initApp;
  scriptMapa = document.createElement("script");
  scriptMapa.src = mapaElemento.dataset.mapaSrc;
  scriptMapa.async = true;
  scriptMapa.onerror = () => {
    mapaElemento.textContent = "Mapa indisponível. Você pode preencher o endereço manualmente.";
    scriptMapa.remove();
    scriptMapa = null;
  };
  document.head.append(scriptMapa);
}
const observadorMapa = typeof IntersectionObserver === "function"
  ? new IntersectionObserver(entradas => {
      if (entradas.some(entrada => entrada.isIntersecting)) carregarMapa();
    }, { rootMargin: "300px" })
  : null;
if (observadorMapa) observadorMapa.observe(mapaElemento);
else carregarMapa();
locationSearch.addEventListener("focus", carregarMapa);
window.addEventListener("online", carregarMapa);
function initApp(){
  geocoder = new google.maps.Geocoder();
  map = new google.maps.Map(document.getElementById("map"), {
    center: MT_CENTER, zoom: MT_ZOOM,
    mapTypeControl: false, streetViewControl: false,
    fullscreenControl: false, clickableIcons: false,
    gestureHandling: "cooperative"
  });
  window.AQHeatmapLayer.bindTheme(map);

  map.addListener("click", (e) => {
    setMarker(e.latLng.lat(), e.latLng.lng(), { reverse: true, overwrite: true });
  });

  if(google.maps.places?.Autocomplete){
    autocomplete = new google.maps.places.Autocomplete(locationSearch, {
      componentRestrictions: { country: "br" },
      fields: ["address_components", "formatted_address", "geometry", "name"],
      bounds: { south: -18.1, west: -61.7, north: -7.3, east: -50.2 },
      strictBounds: false
    });
    autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      if(!place.geometry || !place.geometry.location) return;
      geocodeRequest++;
      const lat = place.geometry.location.lat();
      const lng = place.geometry.location.lng();
      if(!dentroDeMT(lat, lng)){
        // Não troca o município digitado pelo de outro estado.
        map.setZoom(15); map.panTo({ lat, lng });
        setMarker(lat, lng, { fillInput: false });
        showToast("Esse local fica fora de Mato Grosso. Escolha um local dentro de MT.");
        return;
      }
      const incomplete = fillAddressFromPlace(place, { overwrite: true });
      map.setZoom(15);
      map.panTo({ lat, lng });
      setMarker(lat, lng, { fillInput: false });
      if(!city.value.trim()) reverseGeocode(lat, lng, { overwrite: false });
      showToast(incomplete
        ? "Ponto selecionado. Se souber, acrescente uma referência para ajudar a equipe."
        : "Endereço preenchido. Confira os dados antes de enviar.");
    });
    locationSearch.addEventListener("keydown", event => {
      if(event.key === "Enter" && [...document.querySelectorAll(".pac-container")].some(el => el.offsetHeight > 0)){
        event.preventDefault();
      }
    });
  } else {
    showToast("Sugestões de endereço indisponíveis. Preencha os campos manualmente ou use o GPS.");
  }

  setTimeout(() => google.maps.event.trigger(map, "resize"), 300);
  window.addEventListener("resize", () => google.maps.event.trigger(map, "resize"));

  mapPronto = true;
  aplicarCoordenadasPendentes();

  if(!rascunhoJaRestaurado){
    const restaurou = restaurarRascunho();
    if(restaurou) showToast("Rascunho restaurado. Continue de onde parou.");
  }
}

function getMunicipalityComponent(places){
  const components = (Array.isArray(places) ? places : [places])
    .flatMap(place => place?.address_components || []);
  for(const type of ["administrative_area_level_2", "locality", "postal_town"]){
    const component = components.find(c => c.types?.includes(type) && c.long_name);
    if(component) return { ...component, types: ["administrative_area_level_2"] };
  }
  return null;
}

function fillAddressFromPlace(place, { overwrite = false } = {}){
  const comps = place.address_components || [];
  const get = type => comps.find(c => c.types.includes(type))?.long_name || "";
  const route = get("route");
  const routeType = /^(BR|MT)[ -]?\d/i.test(route) ? "rodovia"
    : /^avenida\b/i.test(route) ? "avenida"
    : /^estrada\b/i.test(route) ? "estrada" : route ? "rua" : "";
  const fields = [
    [streetType, routeType], [streetName, route],
    [streetNumber, get("street_number")],
    [neighborhood, get("sublocality_level_1") || get("sublocality") || get("neighborhood")],
    [city, getMunicipalityComponent(place)?.long_name || ""]
  ];
  fields.forEach(([input, value]) => {
    if(overwrite || !input.value) input.value = value;
    if(input.value) input.closest(".field")?.classList.remove("error");
  });
  city.aqMunicipio?.sync();
  if(place.formatted_address) locationSearch.value = place.formatted_address;
  return !city.value.trim() || !(streetName.value.trim() || reference.value.trim());
}

function setMarker(lat, lng, { fillInput = true, reverse = false, overwrite = false } = {}){
  const pos = { lat, lng };
  if(marker){ marker.setPosition(pos); }
  else{
    marker = new google.maps.Marker({
      map, position: pos, draggable: true,
      animation: google.maps.Animation.DROP,
      icon: {
        url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(fireIconSvg),
        scaledSize: new google.maps.Size(40, 52),
        anchor: new google.maps.Point(20, 52)
      }
    });
    marker.addListener("dragend", (e) => {
      const p = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      updateCoords(p.lat, p.lng);
      reverseGeocode(p.lat, p.lng, { overwrite: true });
    });
  }
  updateCoords(lat, lng);
  if(fillInput) locationSearch.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  if(reverse) reverseGeocode(lat, lng, { overwrite });
}

function updateCoords(lat, lng){
  coordReadout.innerHTML = `
    <i data-lucide="crosshair"></i>
    <span>Ponto selecionado: <strong>${lat.toFixed(5)}, ${lng.toFixed(5)}</strong></span>`;
  latReadout.textContent = lat.toFixed(6);
  lngReadout.textContent = lng.toFixed(6);
  lucide.createIcons();
  conferirPontoMT(lat, lng);
}
function clearMarker(){
  geocodeRequest++;
  pendingCoords = null;
  pendingAddressFill = false;
  conferirPontoMT(null, null);
  if(marker){ marker.setMap(null); marker = null; }
  coordReadout.innerHTML = `<i data-lucide="crosshair"></i><span>Nenhum ponto selecionado no mapa</span>`;
  latReadout.textContent = "—";
  lngReadout.textContent = "—";
  lucide.createIcons();
}
let geocodeRequest = 0;
function reverseGeocode(lat, lng, { overwrite = false } = {}){
  if(!dentroDeMT(lat, lng)){
    // Fora de MT o Google devolveria um município de outro estado.
    geocodeRequest++;
    showToast("Esse ponto fica fora de Mato Grosso. O endereço não foi preenchido.");
    return;
  }
  if(!geocoder){ showToast("GPS obtido. Preencha o endereço manualmente enquanto o mapa carrega."); return; }
  const request = ++geocodeRequest;
  geocoder.geocode({ location: { lat, lng } }, (results, status) => {
    if(request !== geocodeRequest) return;
    if(status === "OK" && results?.[0]){
      const municipality = getMunicipalityComponent(results);
      const place = {
        ...results[0],
        address_components: [
          ...(results[0].address_components || []).filter(c =>
            !c.types?.includes("administrative_area_level_2") &&
            !c.types?.includes("locality") && !c.types?.includes("postal_town")),
          ...(municipality ? [municipality] : [])
        ]
      };
      const incomplete = fillAddressFromPlace(place, { overwrite });
      if(!city.value.trim()){
        showToast("Ponto localizado, mas o Google não informou o município. Se souber, preencha esse campo manualmente.");
        return;
      }
      showToast(incomplete
        ? "Ponto localizado. Se souber, acrescente uma referência para ajudar a equipe."
        : "Endereço preenchido. Confira os dados antes de enviar.");
    } else showToast("Coordenadas obtidas, mas o endereço não foi encontrado. Preencha os campos manualmente.");
  });
}

clearMarkerBtn.addEventListener("click", clearMarker);
centerMTBtn.addEventListener("click", () => { if(map){ map.setCenter(MT_CENTER); map.setZoom(MT_ZOOM); }});
gpsBtn.addEventListener("click", async () => {
  if(!window.AQLocation){ showToast("GPS indisponível. Informe o endereço ou marque o mapa."); return; }
  gpsBtn.disabled = true;
  const original = gpsBtn.innerHTML;
  gpsBtn.textContent = "Obtendo localização...";
  try {
    const position = await window.AQLocation.request();
    if(!position) return;
    const lat = position.latitude, lng = position.longitude;
    if(!dentroDeMT(lat, lng)){
      showToast("Sua localização atual fica fora de Mato Grosso. Busque ou marque no mapa o local do fogo.");
      return;
    }
    if(map){
      map.setZoom(15); map.panTo({ lat, lng });
      setMarker(lat, lng, { reverse: true, overwrite: true });
    } else {
      pendingCoords = { latitude: lat, longitude: lng };
      pendingAddressFill = true;
      updateCoords(lat, lng);
      locationSearch.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      showToast("Ponto selecionado. O endereço será preenchido quando o mapa carregar; você também pode preenchê-lo manualmente.");
    }
  } catch(error){
    showToast(error.code === 1
      ? "Localização não permitida. Informe o endereço ou marque o mapa."
      : "GPS indisponível no momento. Informe o endereço ou marque o mapa.");
  } finally {
    gpsBtn.disabled = false; gpsBtn.innerHTML = original; lucide.createIcons();
  }
});

const MAX_ARQUIVOS   = 5;
const MAX_BYTES_ARQ  = 25 * 1024 * 1024;
const TIPOS_ACEITOS  = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"];

function validarArquivos(){
  const files = Array.from(mediaInput.files || []);
  const erroEl = document.getElementById("mediaError");
  const problemas = [];

  if(files.length > MAX_ARQUIVOS){
    problemas.push(`Selecione no máximo ${MAX_ARQUIVOS} arquivos (você escolheu ${files.length}).`);
  }
  if(files.reduce((n,f)=>n+f.size,0)>50*1024*1024) problemas.push('Os anexos devem somar no máximo 50 MB.');
  files.forEach(f => {
    if(TIPOS_ACEITOS.indexOf(f.type) === -1){
      problemas.push(`"${f.name}": formato não aceito (use JPG, PNG, WEBP, MP4 ou MOV).`);
    } else if(f.size > MAX_BYTES_ARQ){
      problemas.push(`"${f.name}": ${AQ.formatBytes(f.size)} — o limite é ${AQ.formatBytes(MAX_BYTES_ARQ)} por arquivo.`);
    }
  });

  if(erroEl){
    erroEl.textContent = problemas[0] || "";
    erroEl.classList.toggle("show", problemas.length > 0);
  }
  return { ok: problemas.length === 0, problemas, files };
}

function arquivoInvalido(f){
  return TIPOS_ACEITOS.indexOf(f.type) === -1 || f.size > MAX_BYTES_ARQ;
}

function renderListaArquivos(){
  const lista = document.getElementById("fileList");
  const total = document.getElementById("fileTotal");
  const files = Array.from(mediaInput.files || []);
  const uploadTitle = document.querySelector(".upload-title");

  if(!files.length){
    lista.innerHTML = "";
    total.textContent = "";
    uploadTitle.textContent = "Clique para enviar imagens ou vídeos";
    document.querySelector(".upload").style.borderColor = "var(--input-border)";
    return;
  }

  uploadTitle.textContent = files.length === 1 ? "1 arquivo selecionado" : `${files.length} arquivos selecionados`;
  document.querySelector(".upload").style.borderColor = "var(--orange)";

  lista.innerHTML = files.map(f => `
    <li class="${arquivoInvalido(f) ? "invalido" : ""}">
      <i data-lucide="${f.type.startsWith("video") ? "video" : "image"}"></i>
      <span class="fname">${AQ.esc(f.name)}</span>
      <span class="fsize">${AQ.formatBytes(f.size)}</span>
    </li>`).join("");

  const soma = files.reduce((acc, f) => acc + f.size, 0);
  total.textContent = `${files.length} de ${MAX_ARQUIVOS} arquivos • ${AQ.formatBytes(soma)} no total`;
  lucide.createIcons();
}

if (mediaInput.files.length) renderListaArquivos();
mediaInput.addEventListener("change", () => {
  renderListaArquivos();
  validarArquivos();
});


function markError(fieldEl){ fieldEl.classList.add("error"); }
function clearError(fieldEl){ fieldEl.classList.remove("error"); }

[streetType, streetName, streetNumber, neighborhood, city].forEach(el => {
  el.addEventListener("input", () => clearError(el.closest(".field")));
  el.addEventListener("change", () => clearError(el.closest(".field")));
});
document.getElementById("access").addEventListener("change", (e) => clearError(e.target.closest(".field")));

function getReportCoords(){
  let coords = pendingCoords;
  if(marker){ const pos = marker.getPosition(); coords = { latitude: pos.lat(), longitude: pos.lng() }; }
  if(!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)
    || Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) return null;
  return coords;
}
/* Limites do servidor (validation.mjs): acima deles o campo seria apagado sem aviso. */
const LIMITES_TEXTO = [
  { input: streetName, campo: "streetNameField", label: "Nome da via", max: 150 },
  { input: streetNumber, campo: "streetNumberField", label: "Número ou km", max: 150 },
  { input: neighborhood, campo: "neighborhoodField", label: "Bairro", max: 150 },
  { input: reference, campo: "referenceField", label: "Ponto de referência", max: 300 },
  { input: document.getElementById("contact"), campo: "contactField", label: "Contato", max: 150 }
];
/* Confere tudo de uma vez (inclusive os termos) e devolve cada pendência com um nome
   que a pessoa entende, na ordem em que aparece na página. */
function validateForm(){
  const issues = [];
  const add = (el, label, hint) => { if(el && !issues.some(i => i.el === el)) issues.push({ el, label, hint }); };
  [descriptionField, ...["streetTypeField","streetNameField","streetNumberField","neighborhoodField","referenceField","contactField","cityField","accessField"].map(id => document.getElementById(id))]
    .forEach(field => field && clearError(field));
  if (!audio?.has()) {
    const len = descriptionInput.value.trim().length;
    if (len < 20 || descriptionInput.value.length > MAX_DESC) {
      markError(descriptionField);
      add(descriptionField, "Relato", len > MAX_DESC ? "use no máximo 300 caracteres"
        : len ? "faltam " + (20 - len) + " caracteres (mínimo de 20) ou grave um áudio"
        : "escreva pelo menos 20 caracteres ou grave um áudio");
    }
  }
  const coords = getReportCoords();
  if (coords && !conferirPontoMT(coords.latitude, coords.longitude)) {
    add(document.getElementById("mapDetails"), "Ponto no mapa", "fica fora de Mato Grosso");
  }
  if(!AQ.municipio(city.value, reportUf.value)){
    const field=document.getElementById('cityField'); markError(field);
    add(field, "Município", "escolha um município de Mato Grosso na lista");
  }
  if(!coords && !streetName.value.trim() && !reference.value.trim()){
    const field = document.getElementById("streetNameField"); markError(field);
    add(field, "Endereço ou ponto de referência", "informe a via, uma referência ou marque no mapa");
  }
  LIMITES_TEXTO.forEach(({ input, campo, label, max }) => {
    if (input && input.value.length > max) {
      const field = document.getElementById(campo);
      if (field) markError(field);
      add(field || input, label, "use no máximo " + max + " caracteres");
    }
  });
  [
    { grupo:"typeChips", erro:"typeError", selector:".chip.active", label:"Tipo de ocorrência", hint:"escolha Queimada, Fumaça densa ou Fogo controlado" },
    { grupo:"riskGroup", erro:"riskError", selector:".radio-pill.active", label:"Risco à vida", hint:"responda Sim, Não ou Não sei" },
    { grupo:"severityChips", erro:"severityError", selector:".chip.active", label:"Tamanho estimado do fogo", hint:"escolha o tamanho aproximado" }
  ].forEach(({grupo, erro, selector, label, hint}) => {
    const group = document.getElementById(grupo), msg = document.getElementById(erro);
    const missing = !group.querySelector(selector);
    group.classList.toggle("error", missing); msg.classList.toggle("show", missing);
    if(missing) add(group, label, hint);
  });
  const arquivos = validarArquivos();
  if(!arquivos.ok) add(document.getElementById("mediaError"), "Fotos e vídeos", arquivos.problemas[0]);
  const semTermos = !lgpdConsent.checked;
  lgpdError.style.display = semTermos ? "block" : "none";
  if(semTermos) add(document.getElementById("termsRow") || lgpdConsent, "Termos de privacidade", "marque a confirmação");
  issues.sort((a, b) => a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  return { ok: issues.length === 0, issues };
}

/* Lista de pendências logo acima do botão Enviar. Aparece depois da primeira tentativa,
   acompanha as correções e some quando tudo estiver certo. */
let mostrarPendencias = false;
const issuesBox = document.createElement("div");
issuesBox.className = "form-issues"; issuesBox.id = "formIssues"; issuesBox.hidden = true;
issuesBox.setAttribute("role", "alert");
reportForm.querySelector(".form-actions").before(issuesBox);
function irPara(el){
  let parent = el.parentElement;
  while(parent){ if(parent.tagName === "DETAILS") parent.open = true; parent = parent.parentElement; }
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const alvo = el.matches("input,select,textarea,button") ? el : el.querySelector("input:not([type=hidden]),select,textarea,button");
  alvo?.focus({ preventScroll: true });
}
function renderPendencias(issues){
  if(!issues.length){ issuesBox.hidden = true; issuesBox.replaceChildren(); return; }
  issuesBox.hidden = false;
  const titulo = document.createElement("p"); titulo.className = "form-issues-title";
  titulo.textContent = issues.length === 1 ? "Falta 1 item para enviar:" : "Faltam " + issues.length + " itens para enviar:";
  const lista = document.createElement("ul");
  issues.forEach(issue => {
    const li = document.createElement("li"), botao = document.createElement("button"), nome = document.createElement("strong");
    botao.type = "button"; nome.textContent = issue.label;
    botao.append(nome, document.createTextNode(issue.hint ? " — " + issue.hint : ""));
    botao.addEventListener("click", () => irPara(issue.el));
    li.append(botao); lista.append(li);
  });
  issuesBox.replaceChildren(titulo, lista);
}
let revalidarTimer = null;
function revalidar(){
  if(!mostrarPendencias) return;
  clearTimeout(revalidarTimer);
  revalidarTimer = setTimeout(() => renderPendencias(validateForm().issues), 150);
}
["input", "change", "click"].forEach(ev => reportForm.addEventListener(ev, event => {
  if(event.target?.closest?.("#formIssues, #cancelBtn")) return;
  revalidar();
}));

/* ===== PERSISTÊNCIA DO FORMULÁRIO (rascunho) ===== */

function salvarRascunho(){
  if(!reportForm) return;

  const getActive = (id) => document.querySelector(`#${id} .chip.active, #${id} .radio-pill.active`)?.dataset.value || null;
  const getChecked = (id) => Array.from(document.getElementById(id)?.querySelectorAll(".check-item.checked") || []).map(i => i.dataset.value);

  let coords = pendingCoords;
  if(marker){
    const pos = marker.getPosition();
    coords = { latitude: pos.lat(), longitude: pos.lng() };
  }

  const draft = {
    tipo: getActive("typeChips"),
    gravidade: getActive("severityChips"),
    situacao: getActive("situationGroup"),
    risco: getActive("riskGroup"),
    equipe: getActive("teamGroup"),
    link: getActive("linkGroup"),
    proximoDe: getChecked("proximityGrid"),
    buscaLocal: locationSearch.value,
    descricao: descriptionInput.value,
    acesso: document.getElementById("access").value,
    contato: document.getElementById("contact").value,
    tipoVia: streetType.value,
    nomeVia: streetName.value,
    numeroOuKm: streetNumber.value,
    bairro: neighborhood.value,
    municipio: city.value,
    referencia: reference.value,
    lgpdAceito: lgpdConsent.checked,
    coordenadas: coords,
    _salvoEm: Date.now()
  };

  try {
    sessionStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(draft));
  } catch (e) {
    throw new Error("Não foi possível guardar o formulário.", { cause: e });
  }
}

async function salvarRascunhoCompleto(){
  try {
    await audio?.saveDraft(Array.from(mediaInput.files || []));
    salvarRascunho();
    return true;
  } catch {
    showToast("Não foi possível salvar o rascunho de áudio. Continue nesta página ou baixe o áudio antes de sair.");
    return false;
  }
}

function restaurarRascunho(){
  try {
    const raw = sessionStorage.getItem(FORM_DRAFT_KEY);
    if(!raw) return false;

    const draft = JSON.parse(raw);
    if(Date.now() - (draft._salvoEm || 0) > DRAFT_TTL_MS){
      sessionStorage.removeItem(FORM_DRAFT_KEY);
      return false;
    }

    const setActive = (id, value) => {
      if(!value) return;
      const el = document.querySelector(`#${id} [data-value="${value}"]`);
      if(el){
        const container = document.getElementById(id);
        if(container){
          container.querySelectorAll(".chip, .radio-pill").forEach(c => c.classList.remove("active"));
        }
        el.classList.add("active");
      }
    };
    setActive("typeChips", draft.tipo);
    document.getElementById("severityChips").querySelectorAll(".chip").forEach(chip => {
      if (chip.dataset.value === draft.gravidade) chip.click();
    });
    setActive("situationGroup", draft.situacao);
    setActive("teamGroup", draft.equipe);
    setActive("linkGroup", draft.link);
    if(draft.link){
      const selectedLink = document.querySelector("#linkGroup .radio-pill.active");
      if(selectedLink) selectedLink.click();
    }

    if(draft.risco){
      const riskPill = document.querySelector(`#riskGroup [data-value="${draft.risco}"]`);
      if(riskPill){
        document.querySelectorAll("#riskGroup .radio-pill").forEach(p => p.classList.remove("active"));
        riskPill.classList.add("active");
        riskChoice = draft.risco;
        riskBlock.classList.toggle("has-risk", draft.risco === "sim");
      }
    }

    if(Array.isArray(draft.proximoDe) && draft.proximoDe.length){
      draft.proximoDe.forEach(val => {
        const item = document.querySelector(`#proximityGrid [data-value="${val}"]`);
        if(item) item.classList.add("checked");
      });
    }

    locationSearch.value = draft.buscaLocal || "";
    descriptionInput.value = draft.descricao || "";
    document.getElementById("access").value = draft.acesso || "";
    document.getElementById("contact").value = draft.contato || "";
    streetType.value = draft.tipoVia || "";
    streetName.value = draft.nomeVia || "";
    streetNumber.value = draft.numeroOuKm || "";
    neighborhood.value = draft.bairro || "";
    city.value = draft.municipio || "";
    city.aqMunicipio?.sync();
    reference.value = draft.referencia || "";
    lgpdConsent.checked = !!draft.lgpdAceito;

    if(draft.coordenadas && draft.coordenadas.latitude != null){
      if(mapPronto && map && window.google && window.google.maps){
        try {
          setMarker(draft.coordenadas.latitude, draft.coordenadas.longitude, { fillInput: false });
          map.setCenter({ lat: draft.coordenadas.latitude, lng: draft.coordenadas.longitude });
          map.setZoom(15);
        } catch (e) {   }
      } else {
        pendingCoords = draft.coordenadas;
        // Mostra o ponto já recuperado mesmo antes de o mapa carregar.
        updateCoords(draft.coordenadas.latitude, draft.coordenadas.longitude);
      }
    }

    updateCharCounter();
    rascunhoJaRestaurado = true;
    sessionStorage.removeItem(FORM_DRAFT_KEY);
    return true;
  } catch (e) {
    console.warn("[draft] erro ao restaurar:", e);
    return false;
  }
}

function limparRascunho(){
  sessionStorage.removeItem(FORM_DRAFT_KEY);
}

const estadoMecanismo = document.getElementById("estadoMecanismo");
AQ.reports.statusMecanismo?.().then(estado => {
  if (estado === "pronto") return;
  estadoMecanismo.hidden = false;
  estadoMecanismo.textContent = estado === "funcao_antiga"
    ? "Ambiente de testes: a função do Supabase ainda não foi atualizada com o mecanismo de segurança."
    : "Ambiente de testes: as migrations do mecanismo ainda não estão disponíveis no Supabase.";
}).catch(() => {});

const chaveRelatosDaAba = "aq_ultimo_relato_anonimo";
function assinaturaLocal({tipo, endereco}) {
  const normalizar = valor => String(valor ?? "").trim().toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
  const posicao = endereco.coordenadas;
  const detalhes = posicao
    ? [posicao.latitude.toFixed(3), posicao.longitude.toFixed(3)]
    : [endereco.nomeVia, endereco.numeroOuKm, endereco.bairro, endereco.pontoReferencia].map(normalizar);
  return [tipo, endereco.municipioIbge, ...detalhes].join("|");
}
async function hashLocalRelato(relato) {
  if (!crypto.subtle) return null;
  const dados = new TextEncoder().encode(assinaturaLocal(relato));
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", dados));
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
function relatosRecentesDaAba() {
  try {
    const dados = JSON.parse(sessionStorage.getItem(chaveRelatosDaAba));
    const relatos = Array.isArray(dados) ? dados : [dados];
    return relatos.filter(relato => typeof relato?.hash === "string" && Date.now() < relato.expira);
  } catch {
    return [];
  }
}
function lembrarRelatoDaAba(hash) {
  if (!hash) return;
  try {
    const recentes = relatosRecentesDaAba().filter(relato => relato.hash !== hash);
    recentes.unshift({ hash, expira: Date.now() + 30 * 60000 });
    sessionStorage.setItem(chaveRelatosDaAba, JSON.stringify(recentes.slice(0, 12)));
  } catch {}
}

function pontoDistante(ponto) {
  const atual = window.AQLocation?.getCached();
  if (!ponto || !atual || !Number.isFinite(atual.accuracy) || atual.accuracy > 1000) return false;
  const rad = valor => valor * Math.PI / 180;
  const a = Math.sin(rad(ponto.latitude - atual.latitude) / 2) ** 2
    + Math.cos(rad(atual.latitude)) * Math.cos(rad(ponto.latitude))
    * Math.sin(rad(ponto.longitude - atual.longitude) / 2) ** 2;
  const distancia = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  return distancia > 5 + atual.accuracy / 1000;
}

async function confirmarEnvio(duplicata, distante, repetidaNaAba) {
  if (!duplicata && !distante && !repetidaNaAba) return true;
  const janela = document.createElement("dialog");
  janela.className = "link-recovery-dialog";
  janela.setAttribute("aria-labelledby", "tituloRevisarEnvio");
  janela.innerHTML = `<div class="link-recovery-content">
    <h2 id="tituloRevisarEnvio">Confira antes de enviar</h2>
    ${duplicata ? "<p>Sua conta já enviou um relato parecido nesse local recentemente. Acompanhe o registro ou envie outro se houver informação nova.</p>" : ""}
    ${repetidaNaAba ? "<p>Um relato parecido já foi enviado nesta aba. Se houver informação nova, você pode continuar.</p>" : ""}
    ${distante ? "<p>O ponto indicado fica longe da posição obtida neste navegador. Se você avistou o fogo de longe ou saiu do local, pode continuar após conferir o ponto.</p>" : ""}
    <form method="dialog" class="link-recovery-actions">
      <button type="submit" value="revisar" class="btn btn-outline" autofocus>Voltar ao formulário</button>
      ${duplicata ? '<a class="btn btn-outline" href="minhas-denuncias.html" target="_blank" rel="noopener">Acompanhar em outra aba</a>' : ""}
      <button type="submit" value="enviar" class="btn btn-primary">Enviar mesmo assim</button>
    </form>
  </div>`;
  const resultado = new Promise(resolver => {
    janela.addEventListener("close", () => {
      janela.remove();
      resolver(janela.returnValue === "enviar");
    }, { once: true });
  });
  document.body.append(janela);
  janela.showModal();
  return resultado;
}

function atualizarBotaoDeEnvio() {
  const botao = reportForm.querySelector('button[type="submit"]');
  if (!botao.disabled) botao.textContent = navigator.onLine === false
    ? "Guardar para enviar depois" : "Enviar denúncia";
}
window.addEventListener("online", atualizarBotaoDeEnvio);
window.addEventListener("offline", atualizarBotaoDeEnvio);
atualizarBotaoDeEnvio();
let submitting=false, submissionKey=crypto.randomUUID(), submissionSignature='', proof;
reportForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if(submitting)return;
  if(audio?.isRecording()){showToast("Finalize a gravação antes de enviar.");return;}

  const { ok, issues } = validateForm();
  mostrarPendencias = true;
  renderPendencias(issues);
  if(!ok){
    // Diz o que falta e leva ao primeiro item; a lista completa fica acima do botão.
    showToast(issues.length === 1
      ? "Falta: " + issues[0].label + " (" + issues[0].hint + ")."
      : "Faltam " + issues.length + " itens. Veja a lista acima do botão Enviar.");
    irPara(issues[0].el);
    return;
  }

  if (navigator.onLine === false && linkChoice !== "anonima") {
    showToast("Sem internet. Selecione o envio anônimo para guardar a denúncia neste aparelho.");
    return;
  }
  if(linkChoice !== "anonima" && !currentUser){
    if (!await salvarRascunhoCompleto()) return;
    showToast("Faça login para acompanhar. Seus dados foram salvos.");
    setTimeout(() => {
      window.location.href = "entrar.html?redirect=denuncia&motivo=acompanhar";
    }, 1200);
    return;
  }

  const getActive = (id) => document.querySelector(`#${id} .chip.active, #${id} .radio-pill.active`)?.dataset.value || null;
  const getChecked = (id) => Array.from(document.getElementById(id)?.querySelectorAll(".check-item.checked") || []).map(i => i.dataset.value);

  const coords = getReportCoords();
  const municipality = AQ.municipio(city.value, reportUf.value);

  const recording = audio?.file();
  const novaDenuncia = {
    relato: recording ? "audio" : "texto",
    vincular: linkChoice !== "anonima" && !!currentUser,
    canal: linkChoice === "telegram" ? "telegram" : "email",
    tipo: getActive("typeChips"),
    gravidade: getActive("severityChips"),
    situacao: getActive("situationGroup"),
    descricao: recording ? null : descriptionInput.value.trim(),
    riscoAVida: (riskChoice || getActive("riskGroup")) === "nao-sei" ? null : (riskChoice || getActive("riskGroup")) === "sim",
    riscoAVidaResposta: riskChoice || getActive("riskGroup"),
    proximoDe: getChecked("proximityGrid"),
    acesso: document.getElementById("access").value || null,
    equipeNoLocal: getActive("teamGroup"),
    endereco: {
      tipoVia: streetType.value || null,
      nomeVia: streetName.value.trim() || null,
      numeroOuKm: streetNumber.value.trim() || null,
      bairro: neighborhood.value.trim() || null,
      municipio: municipality.nome,
      uf: reportUf.value,
      municipioIbge: municipality.id,
      pontoReferencia: reference.value.trim() || null,
      coordenadas: coords
    },
    contato: document.getElementById("contact").value || null,
    arquivos: mediaInput.files.length,
    privacidade: { aceito: true }
  };
  const files=Array.from(mediaInput.files||[]);
  if(files.reduce((total,file)=>total+file.size,recording?.size || 0)>50*1024*1024){
    showToast('O áudio e os anexos juntos devem ter até 50 MB.');
    return;
  }
  const signature=JSON.stringify([novaDenuncia,[...files, ...(recording ? [recording] : [])].map(f=>[f.name,f.size,f.lastModified])]);
  if(submissionSignature&&signature!==submissionSignature){submissionKey=crypto.randomUUID();proof=undefined;}
  submissionSignature=signature;
  submitting=true;
  const submitBtn=reportForm.querySelector('button[type="submit"]'),original=submitBtn.innerHTML;
  submitBtn.disabled=true;submitBtn.textContent='Enviando denúncia e anexos...';cancelBtn.disabled=true;
  async function guardarParaReconexao() {
    if (novaDenuncia.vincular || !AQ.filaDenuncias) throw Error("Conecte-se à internet para enviar esta denúncia.");
    const confirmacao = confirm(
      "Guardar esta denúncia anônima por até 24 horas e tentar enviar quando a conexão voltar? " +
      "O relato, a localização e os anexos ficam neste aparelho. O contato preenchido não será enviado."
    );
    if (!confirmacao) return;
    try {
      await AQ.filaDenuncias.guardar(novaDenuncia, files, submissionKey, proof, recording);
    } catch {
      throw Error("O aparelho não conseguiu guardar a denúncia. Mantenha o formulário aberto e tente novamente.");
    }
    cancelBtn.disabled = false;
    cancelBtn.click();
    submissionKey = crypto.randomUUID();
    submissionSignature = "";
    proof = undefined;
    showToast("Denúncia guardada. Aguarde a confirmação de envio. Em caso de perigo imediato, ligue 193.");
    document.getElementById("filaDenuncias")?.scrollIntoView({ block: "center" });
  }
  let protocolo = null;
  try {
    const hash = await hashLocalRelato(novaDenuncia).catch(() => null);
    const repetidaNaAba = relatosRecentesDaAba().some(relato => relato.hash === hash);
    let duplicata = false;
    if (novaDenuncia.vincular && AQ.reports.verificarRelatoParecido) {
      submitBtn.textContent = "Conferindo relato…";
      duplicata = await AQ.reports.verificarRelatoParecido(novaDenuncia).catch(() => false);
    }
    if (!await confirmarEnvio(duplicata, pontoDistante(coords), !duplicata && repetidaNaAba)) return;
    submitBtn.textContent = "Enviando denúncia e anexos...";
    if (!novaDenuncia.vincular && !proof) {
      const claim = await AQ.reportClaim.prepare();
      proof = claim.secret;
      submissionKey = claim.submissionKey;
    }
    if (navigator.onLine === false) {
      await guardarParaReconexao();
      return;
    }
    try {
      const resultado = await AQ.reports.submit(novaDenuncia,files,submissionKey,novaDenuncia.vincular ? null : proof,recording);
      protocolo = resultado?.protocolo || null;
    } catch (erro) {
      if (novaDenuncia.vincular || (!erro.falhaConexao && navigator.onLine !== false)) throw erro;
      await guardarParaReconexao();
      return;
    }
    lembrarRelatoDaAba(hash);
  }
  catch(error){showToast(error.message);return;}
  finally {submitting=false;submitBtn.disabled=false;submitBtn.innerHTML=original;cancelBtn.disabled=false;atualizarBotaoDeEnvio();lucide.createIcons();}
  submitBtn.disabled=true;submitting=true;
  limparRascunho();
  showToast("Denúncia registrada.");

  audio?.clear();
  void audio?.deleteDraft();
  if (novaDenuncia.vincular && novaDenuncia.canal === "telegram") {
    AQ.abrirTelegram(protocolo);
    return;
  }
  if (novaDenuncia.vincular) {
    const dialogo = document.createElement("dialog");
    dialogo.className = "link-recovery-dialog";
    dialogo.setAttribute("aria-labelledby", "denunciaEnviadaTitulo");
    dialogo.innerHTML = `<div class="link-recovery-content">
      <h2 id="denunciaEnviadaTitulo">Denúncia enviada com sucesso</h2>
      <div data-protocolo></div>
      <p>Acompanhe o andamento em Minhas denúncias e receba avisos por e-mail se essa preferência estiver ativada na sua conta.</p>
      <div class="link-recovery-actions">
        <a class="btn btn-primary" href="minhas-denuncias.html" autofocus>Minhas denúncias</a>
        <a class="btn btn-outline" href="denuncia.html">Registrar outra</a>
      </div>
    </div>`;
    dialogo.addEventListener("close", () => location.assign("minhas-denuncias.html"), { once: true });
    AQ.mostrarProtocolo?.(dialogo.querySelector("[data-protocolo]"), protocolo);
    document.body.append(dialogo);
    dialogo.showModal();
    return;
  }
  try {
    AQ.reportClaim.offer(proof, currentUser, protocolo);
  } catch {
    showToast("Denúncia registrada. O navegador não pôde guardar o comprovante de acompanhamento.");
  }
});

cancelBtn.addEventListener("click", () => {
  limparRascunho();
  audio?.clear();
  void audio?.deleteDraft();
  reportForm.reset();
  clearMarker();
  if(map){ map.setCenter(MT_CENTER); map.setZoom(MT_ZOOM); }

  document.querySelectorAll("#typeChips .chip").forEach(c => c.classList.remove("active"));
  document.querySelectorAll("#severityChips .chip").forEach(chip => {
    chip.classList.remove("active");
    chip.setAttribute("aria-pressed", "false");
  });
  reportForm.querySelectorAll(".chips.error, .radio-group.error").forEach(grupo => grupo.classList.remove("error"));
  reportForm.querySelectorAll(".group-error.show").forEach(aviso => aviso.classList.remove("show"));
  conferirPontoMT(null, null);
  mostrarPendencias = false;
  renderPendencias([]);
  document.querySelectorAll("#situationGroup .radio-pill").forEach(p => p.classList.toggle("active", p.dataset.value === "nao-sei"));
  document.querySelectorAll("#teamGroup .radio-pill").forEach((p, i) => p.classList.toggle("active", i === 2));
  document.querySelectorAll("#riskGroup .radio-pill").forEach(p => p.classList.remove("active"));
  const canalPadrao = currentUser ? "acompanhar" : "anonima";
  linkGroup.querySelector(`[data-value="${canalPadrao}"]`).click();
  document.querySelectorAll(".check-item").forEach(i => i.classList.remove("checked"));
  document.getElementById("access").value = "";
  riskBlock.classList.remove("has-risk");
  lgpdConsent.checked = false;
  lgpdError.style.display = "none";
  document.querySelectorAll(".field.error").forEach(f => f.classList.remove("error"));
  updateCharCounter();

  riskChoice = null;
  renderListaArquivos();
  document.querySelector(".upload-title").textContent = "Clique para enviar imagens ou vídeos";
  document.querySelector(".upload").style.borderColor = "var(--input-border)";
  showToast("Formulário limpo.");
});
setTimeout(() => {
  if (!map && window.google?.maps?.Map && typeof initApp === "function") {
    console.warn("[maps] Google Maps não inicializou a tempo — iniciando sem mapa.");
    try { initApp(); } catch(e) { console.warn(e); }
  }
}, 5000);
})();
