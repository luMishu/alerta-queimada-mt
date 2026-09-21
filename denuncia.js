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
const MIN_DESC         = 15;

const riskBlock     = document.getElementById("riskBlock");
const linkGroup     = document.getElementById("linkGroup");
const loginInfoBox  = document.getElementById("loginInfoBox");
const loggedInfoBox = document.getElementById("loggedInfoBox");
const loggedEmail   = document.getElementById("loggedEmail");
const lgpdConsent   = document.getElementById("lgpdConsent");
const lgpdError     = document.getElementById("lgpdError");

const currentUser = JSON.parse(localStorage.getItem("user") || "null");
let linkChoice = currentUser ? "acompanhar" : "anonima";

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
/* Logado: o avatar/menu vem de js/user-menu.js.
   Deslogado: mostramos só o botão "Entrar". */
function renderNavUser(){
  if(!currentUser && navUserSlot){
    navUserSlot.innerHTML = `<a href="login.html" class="btn btn-outline">Entrar</a>`;
  }
  lucide.createIcons();
}
renderNavUser();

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
let riskChoice = null;   // guardado aqui, junto com a seleção
setupRadioGroup("riskGroup", (val) => {
  riskChoice = val;
  riskBlock.classList.toggle("has-risk", val === "sim");
  document.getElementById("riskError").classList.remove("show");
});

/* Limpa a mensagem de erro assim que o usuário escolhe algo */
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
    loginInfoBox.querySelector("span").innerHTML = val === "acompanhar"
      ? 'Para acompanhar com conta, você precisa estar logado. <a href="login.html">Entrar</a> ou <a href="login.html">criar conta</a>. Você <strong>também pode</strong> consultar pelo protocolo em <a href="consulta.html">Acompanhar denúncia</a>.'
      : 'Sua denúncia será <strong>anônima</strong>. Você receberá um protocolo e poderá consultar o status em <a href="consulta.html">Acompanhar denúncia</a>.';
  } else {
    if(val === "acompanhar"){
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

/* Estado inicial do bloco de privacidade */
if(currentUser){
  document.querySelectorAll("#linkGroup .radio-pill").forEach(p => {
    p.classList.toggle("active", p.dataset.value === "acompanhar");
  });
  loggedEmail.textContent = currentUser.email;
  loggedInfoBox.style.display = "flex";
  loginInfoBox.style.display = "none";
  linkChoice = "acompanhar";
}

/* CONTADOR */
function updateCharCounter(){
  const len = descriptionInput.value.length;
  charCounter.textContent = `${len} / ${MAX_DESC}`;
  charCounter.classList.remove("warning", "ok");
  if(len === 0) return;
  if(len < MIN_DESC) charCounter.classList.add("warning");
  else charCounter.classList.add("ok");
}
descriptionInput.addEventListener("input", () => {
  updateCharCounter();
  if(descriptionInput.value.trim().length >= MIN_DESC) clearError(descriptionField);
});
updateCharCounter();

/* GOOGLE MAPS */
const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM   = 6;
let map, geocoder, autocomplete, marker;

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
    setMarker(e.latLng.lat(), e.latLng.lng(), { reverse: true });
  });

  autocomplete = new google.maps.places.Autocomplete(locationSearch, {
    componentRestrictions: { country: "br" },
    fields: ["address_components", "formatted_address", "geometry", "name"],
    types: ["geocode", "establishment"]
  });
  autocomplete.addListener("place_changed", () => {
    const place = autocomplete.getPlace();
    if(!place.geometry || !place.geometry.location) return;
    fillAddressFromPlace(place);
    if(!marker){
      const lat = place.geometry.location.lat();
      const lng = place.geometry.location.lng();
      map.setZoom(15); map.panTo({ lat, lng });
      setMarker(lat, lng, { fillInput: false });
    }
  });

  setTimeout(() => google.maps.event.trigger(map, "resize"), 300);
  window.addEventListener("resize", () => google.maps.event.trigger(map, "resize"));
}

function fillAddressFromPlace(place){
  const comps = place.address_components || [];
  const get = (type) => {
    const c = comps.find(x => x.types.includes(type));
    return c ? c.long_name : "";
  };
  const route = get("route");
  const isHighway = route.match(/^(BR|MT)/i);
  if(isHighway){ streetType.value = "rodovia"; }
  else if(route && !streetType.value){ streetType.value = "rua"; }
  if(route && !streetName.value) streetName.value = route;
  if(!streetNumber.value) streetNumber.value = get("street_number");
  if(!neighborhood.value) neighborhood.value = get("sublocality_level_1") || get("neighborhood");
  if(!city.value) city.value = get("administrative_area_level_2") || get("locality");
  if(!route && place.formatted_address) reference.value = place.formatted_address;

  ["streetTypeField","streetNameField","streetNumberField","neighborhoodField","cityField"].forEach(id => {
    document.getElementById(id)?.classList.remove("error");
  });
}

function setMarker(lat, lng, { fillInput = true, reverse = false } = {}){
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
      if(reverse) reverseGeocode(p.lat, p.lng);
    });
  }
  updateCoords(lat, lng);
  if(fillInput) locationSearch.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  if(reverse) reverseGeocode(lat, lng);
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
  if(marker){ marker.setMap(null); marker = null; }
  coordReadout.innerHTML = `<i data-lucide="crosshair"></i><span>Nenhum ponto selecionado no mapa</span>`;
  latReadout.textContent = "—";
  lngReadout.textContent = "—";
  lucide.createIcons();
}
function reverseGeocode(lat, lng){
  geocoder.geocode({ location: { lat, lng } }, (results, status) => {
    if(status === "OK" && results && results[0]) fillAddressFromPlace(results[0]);
  });
}

clearMarkerBtn.addEventListener("click", clearMarker);
centerMTBtn.addEventListener("click", () => { if(map){ map.setCenter(MT_CENTER); map.setZoom(MT_ZOOM); }});

gpsBtn.addEventListener("click", () => {
  if(!navigator.geolocation){ showToast("Geolocalização não suportada."); return; }
  gpsBtn.disabled = true;
  const original = gpsBtn.innerHTML;
  gpsBtn.innerHTML = '<i data-lucide="loader-2"></i> Obtendo...';
  lucide.createIcons();
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      if(map){ map.setZoom(15); map.panTo({ lat, lng }); setMarker(lat, lng, { reverse: true }); }
      gpsBtn.disabled = false; gpsBtn.innerHTML = original; lucide.createIcons();
      showToast("Localização obtida com sucesso!");
    },
    (err) => {
      gpsBtn.disabled = false; gpsBtn.innerHTML = original; lucide.createIcons();
      /* 1 = permissão negada, 2 = posição indisponível, 3 = tempo esgotado */
      const MENSAGENS = {
        1: "Permissão de localização negada. Libere o acesso nas configurações do navegador ou marque o ponto no mapa.",
        2: "Não conseguimos determinar sua posição agora. Verifique o GPS/sinal e tente de novo.",
        3: "A busca pela localização demorou demais. Tente novamente ou marque o ponto no mapa."
      };
      showToast(MENSAGENS[err && err.code] || "Não foi possível obter sua localização.");
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

/* ===== ANEXOS: regras de upload ===== */
const MAX_ARQUIVOS   = 5;
const MAX_BYTES_ARQ  = 25 * 1024 * 1024;   // 25 MB por arquivo
const TIPOS_ACEITOS  = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"];

function validarArquivos(){
  const files = Array.from(mediaInput.files || []);
  const erroEl = document.getElementById("mediaError");
  const problemas = [];

  if(files.length > MAX_ARQUIVOS){
    problemas.push(`Selecione no máximo ${MAX_ARQUIVOS} arquivos (você escolheu ${files.length}).`);
  }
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

function validateForm(){
  let ok = true;
  const errors = [];

  if(descriptionInput.value.trim().length < MIN_DESC){ markError(descriptionField); errors.push(descriptionField); ok = false; }
  else clearError(descriptionField);

  const typeField = document.getElementById("streetTypeField");
  if(!streetType.value){ markError(typeField); errors.push(typeField); ok = false; }
  else clearError(typeField);

  const nameField = document.getElementById("streetNameField");
  if(!streetName.value.trim()){ markError(nameField); errors.push(nameField); ok = false; }
  else clearError(nameField);

  const numberField = document.getElementById("streetNumberField");
  if(!streetNumber.value.trim()){ markError(numberField); errors.push(numberField); ok = false; }
  else clearError(numberField);

  const neighborhoodField = document.getElementById("neighborhoodField");
  if(!neighborhood.value.trim()){ markError(neighborhoodField); errors.push(neighborhoodField); ok = false; }
  else clearError(neighborhoodField);

  const cityField = document.getElementById("cityField");
  if(!city.value.trim()){ markError(cityField); errors.push(cityField); ok = false; }
  else clearError(cityField);

  const accessField = document.getElementById("accessField");
  if(!document.getElementById("access").value){ markError(accessField); errors.push(accessField); ok = false; }
  else clearError(accessField);

  /* Grupos de pílulas obrigatórios: situação, risco à vida e equipe no local.
     Antes só eram lidos no submit — se ninguém clicasse, iam como null. */
  const grupos = [
    { grupo:"situationGroup", erro:"situationError" },
    { grupo:"riskGroup",      erro:"riskError" },
    { grupo:"teamGroup",      erro:"teamError" }
  ];
  grupos.forEach(g => {
    const cont = document.getElementById(g.grupo);
    const msg  = document.getElementById(g.erro);
    const escolhido = cont && cont.querySelector(".radio-pill.active");
    if(!escolhido){
      if(cont) cont.classList.add("error");
      if(msg){ msg.classList.add("show"); errors.push(msg); }
      ok = false;
    } else {
      if(cont) cont.classList.remove("error");
      if(msg) msg.classList.remove("show");
    }
  });

  /* Arquivos anexados precisam estar dentro das regras */
  if(!validarArquivos().ok){
    const me = document.getElementById("mediaError");
    if(me) errors.push(me);
    ok = false;
  }

  return { ok, errors };
}

/* GERA PROTOCOLO NÃO-SEQUENCIAL */
function gerarProtocoloFront(){
  const ano = new Date().getFullYear();
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem I, O, 0, 1
  let sufixo = "";
  for(let i = 0; i < 6; i++) sufixo += chars[Math.floor(Math.random() * chars.length)];
  return `QMD-${ano}-${sufixo}`;
}

/* SUBMIT */
reportForm.addEventListener("submit", (e) => {
  e.preventDefault();

  if(!lgpdConsent.checked){
    lgpdError.style.display = "block";
    lgpdError.scrollIntoView({ behavior: "smooth", block: "center" });
    showToast("Aceite os termos de privacidade.");
    return;
  }

  const { ok, errors } = validateForm();
  if(!ok){
    showToast("Preencha os campos obrigatórios.");
    if(errors[0]) errors[0].scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  if(linkChoice === "acompanhar" && !currentUser){
    showToast("Faça login para acompanhar esta denúncia.");
    setTimeout(() => { window.location.href = "login.html"; }, 1200);
    return;
  }

  const getActive = (id) => document.querySelector(`#${id} .chip.active, #${id} .radio-pill.active`)?.dataset.value || null;
  const getChecked = (id) => Array.from(document.getElementById(id)?.querySelectorAll(".check-item.checked") || []).map(i => i.dataset.value);

  let coords = null;
  if(marker){ const pos = marker.getPosition(); coords = { latitude: pos.lat(), longitude: pos.lng() }; }

  const protocol = gerarProtocoloFront();

  const novaDenuncia = {
    protocolo: protocol,
    userEmail: linkChoice === "acompanhar" && currentUser ? currentUser.email : null,
    anonima: !(linkChoice === "acompanhar" && currentUser),
    status: "pendente",
    criadaEm: Date.now(),
    tipo: getActive("typeChips"),
    gravidade: getActive("severityChips"),
    situacao: getActive("situationGroup"),
    descricao: descriptionInput.value.trim(),
    riscoAVida: (riskChoice || getActive("riskGroup")) === "sim",
    riscoAVidaResposta: riskChoice || getActive("riskGroup"),
    proximoDe: getChecked("proximityGrid"),
    acesso: document.getElementById("access").value,
    equipeNoLocal: getActive("teamGroup"),
    endereco: {
      tipoVia: streetType.value,
      nomeVia: streetName.value.trim(),
      numeroOuKm: streetNumber.value.trim(),
      bairro: neighborhood.value.trim(),
      municipio: city.value.trim(),
      pontoReferencia: reference.value.trim() || null,
      coordenadas: coords
    },
    contato: document.getElementById("contact").value,
    arquivos: mediaInput.files.length,
    historico: [
      { status: "pendente", data: Date.now(), nota: "Denúncia registrada no sistema e aguardando triagem." }
    ]
  };

  const all = JSON.parse(localStorage.getItem("reports") || "[]");
  all.push(novaDenuncia);
  localStorage.setItem("reports", JSON.stringify(all));

  console.log("Denúncia enviada:", novaDenuncia);
  showToast("Denúncia registrada! Protocolo " + protocol);

  // Redireciona para a consulta pública com protocolo pré-preenchido
  setTimeout(() => {
    if(novaDenuncia.userEmail){
      const irPainel = confirm(
        "Denúncia registrada!\n\nProtocolo: " + protocol +
        "\n\nOK → Acompanhar via consulta pública\nCancelar → Ver em Minhas denúncias"
      );
      window.location.href = irPainel
        ? "consulta.html?protocolo=" + encodeURIComponent(protocol)
        : "minhas-denuncias.html";
    } else {
      window.location.href = "consulta.html?protocolo=" + encodeURIComponent(protocol);
    }
  }, 1200);
});

/* CANCELAR */
cancelBtn.addEventListener("click", () => {
  reportForm.reset();
  clearMarker();
  if(map){ map.setCenter(MT_CENTER); map.setZoom(MT_ZOOM); }

  document.querySelectorAll("#typeChips .chip").forEach((c, i) => c.classList.toggle("active", i === 0));
  document.querySelectorAll("#severityChips .chip").forEach((c, i) => c.classList.toggle("active", i === 1));
  document.querySelectorAll("#situationGroup .radio-pill").forEach((p, i) => p.classList.toggle("active", i === 0));
  document.querySelectorAll("#teamGroup .radio-pill").forEach((p, i) => p.classList.toggle("active", i === 2));
  document.querySelectorAll("#riskGroup .radio-pill").forEach((p, i) => p.classList.toggle("active", i === 1));
  document.querySelectorAll("#linkGroup .radio-pill").forEach((p) => {
    p.classList.toggle("active", p.dataset.value === (currentUser ? "acompanhar" : "anonima"));
  });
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

