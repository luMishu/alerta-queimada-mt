(async function () {
try { await AQ.authReady; } catch (error) {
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
// "anonima", "email" ou "telegram": acompanhar (e-mail ou Telegram) exige conta.
let linkChoice = currentUser ? "email" : "anonima";
const CHANNEL_HINT = {
  email: "Os avisos de andamento vão para o e-mail da sua conta.",
  telegram: "Depois de enviar, toque em <strong>Abrir no Telegram</strong> e depois em <strong>Iniciar</strong> para receber os avisos lá."
};

/* Inicializar antes da primeira chamada a restaurarRascunho(). */
const FORM_DRAFT_KEY = "denuncia_draft";
const DRAFT_TTL_MS = 30 * 60 * 1000;

function showToast(msg){
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}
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

/* NAV USER */
function renderNavUser(){
  if(!currentUser && navUserSlot){
    navUserSlot.innerHTML = `<a href="login.html" class="btn btn-outline">Entrar</a>`;
  }
  lucide.createIcons();
}
renderNavUser();

/* ========== COMBOBOX DE CIDADES (MT) ==========
   A denúncia é sempre sobre MT, então não há select de UF.
   Criamos um <select> virtual escondido com apenas "MT" para
   reaproveitar o AQ.prefillCidades() — que espera um select. */
(function ativarComboCidadesMT(){
  const inputCidade = document.getElementById("city");
  if(!inputCidade || typeof AQ.prefillCidades !== "function") return;

  /* Cria um <select> invisível com só MT selecionado */
  const fakeUf = document.createElement("select");
  fakeUf.style.display = "none";
  fakeUf.innerHTML = '<option value="MT" selected>MT</option>';
  inputCidade.parentNode.insertBefore(fakeUf, inputCidade);

  /* Ativa o combo */
  AQ.prefillCidades(fakeUf, inputCidade);

  /* Ajusta o placeholder para o contexto da denúncia */
  inputCidade.placeholder = "Ex.: Cuiabá";
})();

/* SELEÇÕES */
function setupSingleChips(containerId){
  const container = document.getElementById(containerId);
  if(!container) return;
  container.querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
      container.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
    });
  });
}
setupSingleChips("typeChips");
setupSingleChips("severityChips");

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
  } catch (e) { /* ignora */ }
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
      ? 'Para acompanhar por ' + (val === "telegram" ? "Telegram" : "e-mail") + ', você precisa estar logado. <a href="#" class="js-ir-login">Entrar</a> ou <a href="#" class="js-ir-login">criar conta</a>. Você <strong>também pode</strong> consultar pelo protocolo em <a href="consulta.html">Acompanhar denúncia</a>.'
      : 'Sua denúncia será <strong>anônima</strong>. Você receberá um protocolo e poderá consultar o status em <a href="consulta.html">Acompanhar denúncia</a>.';

    /* Antes de ir para o login, salva o que já foi preenchido no formulário
       até agora — senão, ao voltar logado, não há nada para restaurar. */
    loginInfoBox.querySelectorAll(".js-ir-login").forEach(a => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        salvarRascunho();
        showToast("Seus dados foram salvos. Faça login para continuar.");
        window.location.href = "login.html?redirect=denuncia&motivo=acompanhar";
      });
    });
  } else {
    if(val !== "anonima"){
      loggedInfoBox.style.display = "flex";
      loginInfoBox.style.display = "none";
      document.getElementById("channelHint").innerHTML = CHANNEL_HINT[val] || "";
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

/* Estado inicial do bloco de privacidade */
if(currentUser){
  document.querySelectorAll("#linkGroup .radio-pill").forEach(p => {
    p.classList.toggle("active", p.dataset.value === "email");
  });
  loggedEmail.textContent = currentUser.email;
  loggedInfoBox.style.display = "flex";
  loginInfoBox.style.display = "none";
  document.getElementById("channelHint").innerHTML = CHANNEL_HINT.email;
  linkChoice = "email";
}

/* CONTADOR */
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

/* RELATO: ESCREVER OU GRAVAR ÁUDIO
   A pessoa escolhe um dos dois. O áudio é gravado no próprio navegador (MediaRecorder),
   fica só na memória até o envio e não entra no rascunho salvo. */
const AUDIO_MAX_SECONDS = 120;
const audioField = document.getElementById("audioField");
const audioRecordBtn = document.getElementById("audioRecord");
const audioTimer = document.getElementById("audioTimer");
const audioPreview = document.getElementById("audioPreview");
const audioDiscard = document.getElementById("audioDiscard");
let relatoMode = "texto";
const audio = { blob: null, url: null, recorder: null, stream: null, chunks: [], started: 0, ticker: null };
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function setAudioError(message){
  const el = document.getElementById("audioError");
  if(message){ el.textContent = message; markError(audioField); } else clearError(audioField);
}
function setRelato(mode){
  relatoMode = mode === "audio" ? "audio" : "texto";
  descriptionField.style.display = relatoMode === "texto" ? "" : "none";
  audioField.style.display = relatoMode === "audio" ? "" : "none";
  clearError(descriptionField); setAudioError("");
  if(relatoMode === "texto") stopRecording();
  document.querySelectorAll("#relatoGroup .radio-pill").forEach(p => p.classList.toggle("active", p.dataset.value === relatoMode));
}
function discardAudio(){
  stopRecording(true);
  if(audio.url) URL.revokeObjectURL(audio.url);
  audio.blob = audio.url = null;
  audioPreview.removeAttribute("src"); audioPreview.style.display = "none";
  audioDiscard.style.display = "none";
  audioRecordBtn.style.display = "";
  audioTimer.textContent = `0:00 / ${fmtTime(AUDIO_MAX_SECONDS)}`;
}
function pickAudioType(){
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return types.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}
async function startRecording(){
  setAudioError("");
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){
    setAudioError("Este navegador não grava áudio. Use a opção Escrever ou tente em outro navegador.");
    return;
  }
  try { audio.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch(_){ setAudioError("Não foi possível usar o microfone. Permita o acesso ao microfone no navegador e tente de novo."); return; }
  const mimeType = pickAudioType();
  audio.chunks = [];
  audio.recorder = new MediaRecorder(audio.stream, mimeType ? { mimeType, audioBitsPerSecond: 48000 } : undefined);
  audio.recorder.ondataavailable = e => { if(e.data && e.data.size) audio.chunks.push(e.data); };
  audio.recorder.onstop = () => {
    audio.stream?.getTracks().forEach(t => t.stop());
    const seconds = (Date.now() - audio.started) / 1000;
    const type = audio.recorder?.mimeType || mimeType || "audio/webm";
    audio.recorder = audio.stream = null;
    if(audio.discarding || seconds < 2 || !audio.chunks.length){
      audio.discarding = false;
      if(seconds < 2 && audio.chunks.length) setAudioError("O áudio ficou curto demais. Grave pelo menos alguns segundos.");
      return;
    }
    audio.blob = new Blob(audio.chunks, { type });
    audio.url = URL.createObjectURL(audio.blob);
    audioPreview.src = audio.url; audioPreview.style.display = "";
    audioDiscard.style.display = "";
    audioRecordBtn.style.display = "none";
    audioTimer.textContent = `Gravado: ${fmtTime(seconds)}`;
  };
  audio.started = Date.now();
  audio.recorder.start(1000);
  audioRecordBtn.classList.add("recording");
  audioRecordBtn.querySelector("span").textContent = "Parar";
  audioTimer.classList.add("live");
  audio.ticker = setInterval(() => {
    const s = (Date.now() - audio.started) / 1000;
    audioTimer.textContent = `● ${fmtTime(s)} / ${fmtTime(AUDIO_MAX_SECONDS)}`;
    if(s >= AUDIO_MAX_SECONDS) stopRecording();
  }, 250);
}
function stopRecording(discard){
  clearInterval(audio.ticker); audio.ticker = null;
  audioRecordBtn.classList.remove("recording");
  audioRecordBtn.querySelector("span").textContent = "Gravar";
  audioTimer.classList.remove("live");
  if(audio.recorder && audio.recorder.state !== "inactive"){ audio.discarding = !!discard; audio.recorder.stop(); }
}
setupRadioGroup("relatoGroup", setRelato);
audioRecordBtn.addEventListener("click", () => audio.recorder ? stopRecording() : startRecording());
audioDiscard.addEventListener("click", discardAudio);
window.addEventListener("pagehide", () => stopRecording(true));

/* GOOGLE MAPS */
const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM   = 6;
let map, geocoder, autocomplete, marker;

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

const darkStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#263c3f" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#6b9a76" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9ca5b3" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#746855" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#1f2835" }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#f3d19c" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2f3948" }] },
  { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#17263c" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#515c6d" }] },
  { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#17263c" }] }
];

window.initApp = initApp;
function initApp(){
  geocoder = new google.maps.Geocoder();
  map = new google.maps.Map(document.getElementById("map"), {
    center: MT_CENTER, zoom: MT_ZOOM,
    mapTypeControl: false, streetViewControl: false,
    fullscreenControl: false, clickableIcons: false,
    gestureHandling: "cooperative"
  });
  if(htmlEl.getAttribute("data-theme") === "dark") map.setOptions({ styles: darkStyle });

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
      const incomplete = fillAddressFromPlace(place, { overwrite: true });
      const lat = place.geometry.location.lat();
      const lng = place.geometry.location.lng();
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

  /* Se por algum motivo ainda não restauramos nenhum rascunho (ex.: esta
     função rodou antes da restauração inicial), tenta de novo agora.
     Só faz auto-localização se não havia nada para restaurar. */
  if(!rascunhoJaRestaurado){
    const restaurou = restaurarRascunho();
    if(restaurou) showToast("Rascunho restaurado. Continue de onde parou.");
    /* O GPS é solicitado somente pelo botão, para não confundir a
       posição de quem relata com o local da ocorrência. */
  }
}

function getMunicipalityComponent(places){
  const components = (Array.isArray(places) ? places : [places])
    .flatMap(place => place?.address_components || []);
  // No Brasil, o município costuma vir no nível administrativo 2.
  // Ele pode estar em outro resultado, separado do endereço da rua.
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
}
function clearMarker(){
  geocodeRequest++;
  pendingCoords = null;
  pendingAddressFill = false;
  if(marker){ marker.setMap(null); marker = null; }
  coordReadout.innerHTML = `<i data-lucide="crosshair"></i><span>Nenhum ponto selecionado no mapa</span>`;
  latReadout.textContent = "—";
  lngReadout.textContent = "—";
  lucide.createIcons();
}
let geocodeRequest = 0;
function reverseGeocode(lat, lng, { overwrite = false } = {}){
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

/* ===== ANEXOS: regras de upload ===== */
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

mediaInput.addEventListener("change", () => {
  renderListaArquivos();
  validarArquivos();
});


/* VALIDAÇÃO */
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
/* Validação com pendências explicadas: cada item faltando ganha mensagem no próprio campo
   e entra no resumo ao lado do botão Enviar, com link que leva até ele. */
const severityChipsEl = document.getElementById("severityChips");
if(severityChipsEl && !document.getElementById("severityError")){
  const p = document.createElement("p"); p.className = "group-error"; p.id = "severityError";
  p.textContent = "Escolha a gravidade estimada (se não souber, marque a que parece mais próxima).";
  severityChipsEl.after(p);
}
function validateForm(){
  const issues = [];
  const add = (el, label, hint) => { if(el && !issues.some(i => i.el === el)) issues.push({ el, label, hint }); };
  [descriptionField, audioField, ...["streetTypeField","streetNameField","streetNumberField","neighborhoodField","cityField","accessField"].map(id => document.getElementById(id))].forEach(clearError);
  [
    { grupo:"typeChips", erro:"typeError", selector:".chip.active", label:"Tipo de ocorrência", hint:"escolha Queimada, Fumaça densa ou Fogo controlado" }
  ].forEach(checkGroup);
  if(relatoMode === "audio"){
    if(audio.recorder){ setAudioError("Toque em Parar para terminar a gravação antes de enviar."); add(audioField, "Relato em áudio", "termine a gravação tocando em Parar"); }
    else if(!audio.blob){ setAudioError("Grave um áudio contando o que está acontecendo."); add(audioField, "Relato em áudio", "grave o áudio ou troque para escrever"); }
  } else {
    const len = descriptionInput.value.trim().length;
    if(len < 20 || descriptionInput.value.length > MAX_DESC){
      const msg = len < 20 ? (len ? "Escreva mais " + (20 - len) + " caractere(s): a descrição precisa de pelo menos 20." : "Descreva o que está vendo em pelo menos 20 caracteres (ou grave um áudio).") : "A descrição passou de " + MAX_DESC + " caracteres. Resuma um pouco.";
      const el = document.getElementById("descriptionError"); if(el) el.textContent = msg;
      markError(descriptionField); add(descriptionField, "Descrição", len < 20 ? (len ? "faltam " + (20 - len) + " caracteres" : "mínimo de 20 caracteres") : "máximo de " + MAX_DESC + " caracteres");
    }
  }
  checkGroup({ grupo:"riskGroup", erro:"riskError", selector:".radio-pill.active", label:"Risco à vida", hint:"responda Sim, Não ou Não sei" });
  if(!city.value.trim()){ const field = document.getElementById("cityField"); markError(field); add(field, "Município", "digite a cidade em Mato Grosso"); }
  if(!getReportCoords() && !streetName.value.trim() && !reference.value.trim()){
    const field = document.getElementById("streetNameField"); markError(field); add(field, "Endereço ou ponto de referência", "informe a rua/rodovia, uma referência ou marque no mapa");
  }
  checkGroup({ grupo:"severityChips", erro:"severityError", selector:".chip.active", label:"Gravidade estimada", hint:"escolha o tamanho aproximado do fogo" });
  const arquivos = validarArquivos();
  if(!arquivos.ok) add(document.getElementById("mediaError"), "Fotos e vídeos", arquivos.problemas[0]);
  const termos = !lgpdConsent.checked;
  lgpdError.style.display = termos ? "block" : "none";
  if(termos) add(lgpdConsent.closest("label") || lgpdConsent, "Termos de privacidade", "marque a caixa de confirmação");
  return { ok: issues.length === 0, errors: issues.map(i => i.el), issues };

  function checkGroup({grupo, erro, selector, label, hint}){
    const group = document.getElementById(grupo), msg = document.getElementById(erro);
    if(!group) return;
    const missing = !group.querySelector(selector);
    group.classList.toggle("error", missing); msg?.classList.toggle("show", missing);
    if(missing) add(group, label, hint);
  }
}

/* Resumo das pendências, logo acima do botão Enviar. Só aparece depois da primeira tentativa
   e se atualiza enquanto a pessoa corrige, sumindo quando tudo estiver certo. */
let mostrarPendencias = false;
const formActions = reportForm.querySelector(".form-actions");
const issuesBox = document.createElement("div");
issuesBox.className = "form-issues"; issuesBox.id = "formIssues"; issuesBox.hidden = true;
issuesBox.setAttribute("role", "alert"); issuesBox.tabIndex = -1;
formActions.before(issuesBox);
function abrirAte(el){
  let parent = el.parentElement;
  while(parent){ if(parent.tagName === "DETAILS") parent.open = true; parent = parent.parentElement; }
}
function irPara(el){
  abrirAte(el);
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const alvo = el.matches("input,select,textarea,button") ? el : el.querySelector("input:not([type=hidden]),select,textarea,button");
  setTimeout(() => alvo?.focus({ preventScroll: true }), 350);
}
function renderPendencias(issues){
  if(!issues.length){ issuesBox.hidden = true; issuesBox.innerHTML = ""; return; }
  issuesBox.hidden = false;
  issuesBox.innerHTML = '<p class="form-issues-title"><i data-lucide="alert-triangle"></i> ' + (issues.length === 1 ? "Falta 1 item para enviar:" : "Faltam " + issues.length + " itens para enviar:") + '</p><ul></ul>';
  const ul = issuesBox.querySelector("ul");
  issues.forEach(issue => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button";
    const strong = document.createElement("strong"); strong.textContent = issue.label;
    b.append(strong, document.createTextNode(issue.hint ? " — " + issue.hint : ""));
    b.addEventListener("click", () => irPara(issue.el));
    li.append(b); ul.append(li);
  });
  lucide.createIcons();
}
let recheckTimer = null;
function revalidar(){
  if(!mostrarPendencias) return;
  clearTimeout(recheckTimer);
  recheckTimer = setTimeout(() => renderPendencias(validateForm().issues), 150);
}
["input", "change", "click"].forEach(ev => reportForm.addEventListener(ev, revalidar));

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
    console.warn("[draft] não foi possível salvar:", e);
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
    setActive("severityChips", draft.gravidade);
    setActive("situationGroup", draft.situacao);
    setActive("teamGroup", draft.equipe);
    // Rascunhos antigos guardavam "acompanhar", que hoje é o acompanhamento por e-mail.
    setActive("linkGroup", draft.link === "acompanhar" ? "email" : draft.link);
    /* Atualiza também linkChoice e os avisos de privacidade pelo mesmo
       evento usado na seleção manual. Só alterar a classe não atualiza
       o estado utilizado no envio. */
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
    reference.value = draft.referencia || "";
    lgpdConsent.checked = !!draft.lgpdAceito;

    /* As coordenadas dependem do Google Maps já estar pronto. Se o mapa
       ainda não carregou (ou nunca chega a carregar), guardamos a
       coordenada pendente para aplicar depois — os outros campos do
       formulário já foram restaurados de qualquer forma. */
    if(draft.coordenadas && draft.coordenadas.latitude != null){
      if(mapPronto && map && window.google && window.google.maps){
        try {
          setMarker(draft.coordenadas.latitude, draft.coordenadas.longitude, { fillInput: false });
          map.setCenter({ lat: draft.coordenadas.latitude, lng: draft.coordenadas.longitude });
          map.setZoom(15);
        } catch (e) { /* ignora */ }
      } else {
        pendingCoords = draft.coordenadas;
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

/* SUBMIT */
let submitting=false, submissionKey=crypto.randomUUID(), submissionSignature='';
reportForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if(submitting)return;

  const { ok, issues } = validateForm();
  mostrarPendencias = true;
  renderPendencias(issues);
  if(!ok){
    // Diz exatamente o que falta e leva até o primeiro item; o resumo fica ao lado do botão.
    showToast(issues.length === 1 ? "Falta: " + issues[0].label + "." : "Faltam " + issues.length + " itens. Veja a lista acima do botão Enviar.");
    irPara(issues[0].el);
    return;
  }

  if(linkChoice !== "anonima" && !currentUser){
    salvarRascunho();
    showToast("Faça login para acompanhar. Seus dados foram salvos.");
    setTimeout(() => {
      window.location.href = "login.html?redirect=denuncia&motivo=acompanhar";
    }, 1200);
    return;
  }

  const getActive = (id) => document.querySelector(`#${id} .chip.active, #${id} .radio-pill.active`)?.dataset.value || null;
  const getChecked = (id) => Array.from(document.getElementById(id)?.querySelectorAll(".check-item.checked") || []).map(i => i.dataset.value);

  const coords = getReportCoords();

  const novaDenuncia = {
    vincular: linkChoice !== "anonima" && !!currentUser,
    canal: linkChoice !== "anonima" && currentUser ? linkChoice : null,
    tipo: getActive("typeChips"),
    gravidade: getActive("severityChips"),
    situacao: getActive("situationGroup"),
    relato: relatoMode,
    descricao: relatoMode === "texto" ? (descriptionInput.value.trim() || null) : null,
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
      municipio: city.value.trim() || null,
      pontoReferencia: reference.value.trim() || null,
      coordenadas: coords
    },
    contato: document.getElementById("contact").value || null,
    arquivos: mediaInput.files.length,
    privacidade: { aceito: true }
  };
  const files=Array.from(mediaInput.files||[]);
  const audioBlob=relatoMode==="audio"?audio.blob:null;
  const signature=JSON.stringify([novaDenuncia,files.map(f=>[f.name,f.size,f.lastModified]),audioBlob?[audioBlob.size,audio.url]:null]);
  if(submissionSignature&&signature!==submissionSignature)submissionKey=crypto.randomUUID();
  submissionSignature=signature;
  submitting=true;
  const submitBtn=reportForm.querySelector('button[type="submit"]'),original=submitBtn.innerHTML;
  submitBtn.disabled=true;submitBtn.textContent='Enviando denúncia e anexos...';cancelBtn.disabled=true;
  let result;
  try { result=await AQ.reports.submit(novaDenuncia,files,submissionKey,audioBlob); }
  catch(error){showToast(error.message);return;}
  finally {submitting=false;submitBtn.disabled=false;submitBtn.innerHTML=original;cancelBtn.disabled=false;lucide.createIcons();}
  const protocol=result.protocolo;
  submitBtn.disabled=true;submitting=true;
  limparRascunho();
  if(novaDenuncia.canal === "telegram"){ abrirAcompanhamentoTelegram(protocol); return; }
  mostrarConfirmacao(protocol, novaDenuncia.vincular ? "email" : "anonima");
});

/* Confirmação do envio (e-mail ou anônima): no lugar do confirm() do navegador,
   uma tela no estilo do site, sem redirecionar sozinha, com o protocolo copiável. */
function mostrarConfirmacao(protocol, modo){
  const email = modo === "email";
  const consulta = "consulta.html?protocolo=" + encodeURIComponent(protocol);
  const ov = document.createElement("div");
  ov.className = "tg-overlay sent-overlay";
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-modal", "true");
  ov.setAttribute("aria-labelledby", "sentTitle");
  ov.setAttribute("aria-describedby", "sentText");
  ov.innerHTML = `
    <div class="tg-card sent-card">
      <div class="sent-icon" aria-hidden="true"><i data-lucide="check"></i></div>
      <h2 id="sentTitle">Denúncia enviada</h2>
      <p class="sent-sub">Obrigado por avisar. A equipe vai analisar a ocorrência.</p>
      <div class="sent-protocol">
        <span>Protocolo</span>
        <strong id="sentProtocol">${AQ.esc(protocol)}</strong>
        <button type="button" class="btn btn-outline btn-sm" id="sentCopy"><i data-lucide="copy"></i> Copiar</button>
      </div>
      <p id="sentText" class="sent-text">${email
        ? "Enviamos o protocolo para o seu e-mail, e você recebe um aviso a cada mudança de status. Ela também fica em <strong>Minhas denúncias</strong>."
        : "Guarde este protocolo: numa denúncia anônima, ele é a única forma de acompanhar o andamento."}</p>
      <div class="tg-actions sent-actions">
        ${email
          ? '<a class="btn btn-primary" href="minhas-denuncias.html"><i data-lucide="list"></i> Ver minhas denúncias</a>'
          : '<a class="btn btn-primary" href="' + consulta + '"><i data-lucide="search"></i> Acompanhar denúncia</a>'}
        <a class="btn btn-outline" href="denuncia.html">Registrar outra</a>
        <a class="btn btn-ghost" href="index.html">Voltar ao início</a>
      </div>
    </div>`;
  document.body.appendChild(ov);
  document.body.style.overflow = "hidden";
  lucide.createIcons();
  const copy = ov.querySelector("#sentCopy");
  copy.addEventListener("click", async () => {
    try{
      await navigator.clipboard.writeText(protocol);
      copy.innerHTML = '<i data-lucide="check"></i> Copiado'; lucide.createIcons();
    }catch(_){
      const range = document.createRange(); range.selectNodeContents(ov.querySelector("#sentProtocol"));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      showToast("Protocolo selecionado. Use Ctrl+C para copiar.");
    }
  });
  // Foco dentro da janela (teclado e leitor de tela); o Tab circula só entre os botões dela.
  ov.querySelector(".sent-actions .btn-primary").focus();
  ov.addEventListener("keydown", e => {
    if(e.key !== "Tab") return;
    const f = [...ov.querySelectorAll("a[href],button")], first = f[0], last = f[f.length - 1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  });
}

/* ACOMPANHAMENTO PELO TELEGRAM
   O código de uso único é gerado antes de mostrar o botão: assim ele é um link
   comum (sem bloqueio de pop-up). O botão abre o app direto (tg://); se o app
   abrir o chat sem enviar o código, a pessoa copia o código e envia ao bot.
   A tela confirma sozinha; o código vale 10 minutos e pode ser gerado de novo. */
function abrirAcompanhamentoTelegram(protocol){
  const ov = document.createElement("div");
  ov.className = "tg-overlay";
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-modal", "true");
  ov.setAttribute("aria-labelledby", "tgTitle");
  ov.innerHTML = `
    <div class="tg-card sent-card">
      <div class="sent-icon" aria-hidden="true"><i data-lucide="check"></i></div>
      <h2 id="tgTitle">Denúncia enviada</h2>
      <p class="tg-protocol">Protocolo <strong>${AQ.esc(protocol)}</strong></p>
      <p id="tgText" role="status">Preparando o Telegram…</p>
      <div class="tg-actions">
        <a class="btn btn-primary" id="tgOpen" style="display:none" target="_blank" rel="noopener noreferrer"><i data-lucide="send"></i> Abrir no Telegram</a>
        <button type="button" class="btn btn-outline" id="tgRetry" style="display:none">Gerar novo código</button>
        <a class="btn btn-outline" href="minhas-denuncias.html">Ver minhas denúncias</a>
      </div>
      <div class="tg-fallback" id="tgFallback" style="display:none">
        <p>O Telegram abriu mas não conectou? Envie este código na conversa com o bot:</p>
        <div class="tg-code"><strong id="tgCode"></strong><button type="button" class="btn btn-outline btn-sm" id="tgCopy">Copiar</button></div>
        <p class="tg-small" id="tgAlt"></p>
      </div>
    </div>`;
  document.body.appendChild(ov);
  lucide.createIcons();
  const text = ov.querySelector("#tgText"), open = ov.querySelector("#tgOpen"), retry = ov.querySelector("#tgRetry");
  const fallback = ov.querySelector("#tgFallback"), codeEl = ov.querySelector("#tgCode");
  let timer = null;
  ov.querySelector("#tgCopy").addEventListener("click", async () => {
    try{ await navigator.clipboard.writeText(codeEl.textContent); showToast("Código copiado. Cole na conversa com o bot."); }
    catch(_){ showToast("Selecione o código e copie manualmente."); }
  });
  // Já conectado: em vez de sumir com o botão, ele passa a abrir a conversa com o bot (sem código).
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (window.matchMedia && matchMedia("(pointer:coarse)").matches && innerWidth < 900);
  const bot = (window.FIRE_FORCE_SUPABASE || {}).telegramBot || "";
  const connected = () => {
    clearInterval(timer);
    retry.style.display = fallback.style.display = "none";
    text.textContent = "Telegram conectado. O protocolo e as próximas atualizações chegam lá em até 1 minuto.";
    if(/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(bot)){
      open.href = mobile ? "https://t.me/" + bot : "https://web.telegram.org/k/#@" + bot;
      open.innerHTML = '<i data-lucide="send"></i> Abrir conversa no Telegram';
      open.style.display = "";
      lucide.createIcons();
    } else open.style.display = "none";
  };
  async function start(){
    retry.style.display = "none";
    try{
      if((await AQ.auth.telegramStatus()).vinculado){ connected(); return; }
      const link = await AQ.auth.telegramLink();
      // Celular: t.me abre o app direto. Computador: Telegram Web (o app de desktop nem sempre está instalado).
      open.href = mobile ? link.web : link.webApp;
      const alt = ov.querySelector("#tgAlt");
      alt.innerHTML = mobile
        ? 'Não abriu? <a target="_blank" rel="noopener noreferrer">Abrir no Telegram Web</a>.'
        : 'Tem o Telegram instalado no computador? <a>Abrir no aplicativo</a>.';
      alt.querySelector("a").href = mobile ? link.webApp : link.app;
      codeEl.textContent = link.code;
      open.style.display = fallback.style.display = "";
      text.innerHTML = "Falta um passo: toque em <strong>Abrir no Telegram</strong> e depois em <strong>Iniciar</strong>. Esta tela confirma sozinha.";
      let tries = 0;
      clearInterval(timer);
      timer = setInterval(async () => {
        if(++tries > 190){
          clearInterval(timer);
          open.style.display = fallback.style.display = "none"; retry.style.display = "";
          text.textContent = "O código expirou antes de conectar. Gere um novo código para tentar de novo.";
          return;
        }
        try{ if((await AQ.auth.telegramStatus()).vinculado) connected(); }catch(_){}
      }, 3000);
    }catch(error){
      retry.style.display = "";
      text.textContent = AQ.auth.message(error) + " A denúncia foi registrada e aparece em Minhas denúncias.";
    }
  }
  retry.addEventListener("click", start);
  start();
}

/* CANCELAR */
cancelBtn.addEventListener("click", () => {
  limparRascunho();
  reportForm.reset();
  discardAudio();
  setRelato("texto");
  clearMarker();
  if(map){ map.setCenter(MT_CENTER); map.setZoom(MT_ZOOM); }

  document.querySelectorAll("#typeChips .chip").forEach(c => c.classList.remove("active"));
  document.querySelectorAll("#severityChips .chip").forEach(c => c.classList.remove("active"));
  document.querySelectorAll("#situationGroup .radio-pill").forEach(p => p.classList.toggle("active", p.dataset.value === "nao-sei"));
  document.querySelectorAll("#teamGroup .radio-pill").forEach((p, i) => p.classList.toggle("active", i === 2));
  document.querySelectorAll("#riskGroup .radio-pill").forEach(p => p.classList.remove("active"));
  // Clicar na opção padrão (e não só trocar a classe) atualiza linkChoice e os avisos;
  // senão o envio usaria o canal escolhido antes do Cancelar.
  document.querySelector(`#linkGroup .radio-pill[data-value="${currentUser ? "email" : "anonima"}"]`)?.click();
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
/* Fallback: se o Google Maps não chamar initApp em 5s,
   chama mesmo assim para restaurar o rascunho. */
setTimeout(() => {
  if (!map && typeof initApp === "function") {
    console.warn("[maps] Google Maps não inicializou a tempo — iniciando sem mapa.");
    try { initApp(); } catch(e) { console.warn(e); }
  }
}, 5000);
})();
