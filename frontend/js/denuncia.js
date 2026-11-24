lucide.createIcons();
const htmlEl = document.documentElement;
const toast = document.getElementById("toast");
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
const reportForm = document.getElementById("reportForm");
const gpsBtn = document.getElementById("gpsBtn");
const cancelBtn = document.getElementById("cancelBtn");
const mediaInput = document.getElementById("media");
const locationSearch = document.getElementById("locationSearch");
const coordReadout = document.getElementById("coordReadout");
const clearMarkerBtn = document.getElementById("clearMarkerBtn");
const centerMTBtn = document.getElementById("centerMTBtn");
const navUserSlot = document.getElementById("navUserSlot");
const latReadout = document.getElementById("latReadout");
const lngReadout = document.getElementById("lngReadout");
const streetType = document.getElementById("streetType");
const streetName = document.getElementById("streetName");
const streetNumber = document.getElementById("streetNumber");
const neighborhood = document.getElementById("neighborhood");
const city = document.getElementById("city");
const reference = document.getElementById("reference");
const descriptionInput = document.getElementById("description");
const charCounter = document.getElementById("charCounter");
const descriptionField = document.getElementById("descriptionField");
const MAX_DESC = 300;
const riskBlock = document.getElementById("riskBlock");
const linkGroup = document.getElementById("linkGroup");
const loginInfoBox = document.getElementById("loginInfoBox");
const loggedInfoBox = document.getElementById("loggedInfoBox");
const loggedEmail = document.getElementById("loggedEmail");
const lgpdConsent = document.getElementById("lgpdConsent");
const lgpdError = document.getElementById("lgpdError");
const currentUser = JSON.parse(localStorage.getItem("user") || "null");
let linkChoice = currentUser ? "acompanhar" : "anonima";

/* Inicializar antes da primeira chamada a restaurarRascunho(). */
const FORM_DRAFT_KEY = "denuncia_draft";
const DRAFT_TTL_MS = 30 * 60 * 1000;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}
function closeMenu() {
  mainNav.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
}
menuBtn.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
});
mainNav.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMenu));
window.addEventListener("resize", () => {
  if (window.innerWidth > 800) closeMenu();
});

/* NAV USER */
function renderNavUser() {
  if (!currentUser && navUserSlot) {
    navUserSlot.innerHTML = `<a href="entrar.html" class="btn btn-outline">Entrar</a>`;
  }
  lucide.createIcons();
}
renderNavUser();

/* UF e município oficiais são inicializados por js/campos-municipio.js. */

/* SELEÇÕES */
function setupSingleChips(containerId) {
  const recipiente = document.getElementById(containerId);
  if (!recipiente) return;
  recipiente.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      recipiente.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
    });
  });
}
setupSingleChips("typeChips");
setupSingleChips("severityChips");
function setupRadioGroup(groupId, onChange) {
  const grupoLocal = document.getElementById(groupId);
  if (!grupoLocal) return;
  grupoLocal.querySelectorAll(".radio-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      grupoLocal.querySelectorAll(".radio-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      if (onChange) onChange(pill.dataset.value);
    });
  });
}
let riskChoice = null;
let mapPronto = false;
let pendingCoords = null;
let pendingAddressFill = false;
let rascunhoJaRestaurado = false;
function aplicarCoordenadasPendentes() {
  if (!pendingCoords || !mapPronto || !map || !window.google || !window.google.maps) return;
  try {
    setMarker(pendingCoords.latitude, pendingCoords.longitude, {
      fillInput: false,
      reverse: pendingAddressFill,
      overwrite: pendingAddressFill,
    });
    map.setCenter({
      lat: pendingCoords.latitude,
      lng: pendingCoords.longitude,
    });
    map.setZoom(15);
  } catch (e) {
    /* ignora */
  }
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
  if (!currentUser) {
    loginInfoBox.style.display = "flex";
    loggedInfoBox.style.display = "none";
    loginInfoBox.querySelector("span").innerHTML =
      val === "acompanhar"
        ? 'Para acompanhar com conta, você precisa estar logado. <a href="#" class="js-ir-login">Entrar</a> ou <a href="#" class="js-ir-login">criar conta</a>. O acompanhamento fica disponível para denúncias vinculadas à sua conta.'
        : "Sua denúncia será <strong>anônima</strong>. Para acompanhar, entre antes de enviar e escolha vincular à sua conta.";

    /* Antes de ir para o login, salva o que já foi preenchido no formulário
       até agora — senão, ao voltar logado, não há nada para restaurar. */
    loginInfoBox.querySelectorAll(".js-ir-login").forEach((a) => {
      a.addEventListener("click", async (e) => {
        e.preventDefault();
        try {
          await salvarRascunho();
        } catch (erroLocal) {
          showToast("Não foi possível guardar o rascunho. Baixe o áudio antes de sair.");
          return;
        }
        showToast("Seus dados foram salvos. Faça login para continuar.");
        window.location.href = "entrar.html?redirect=denuncia&motivo=acompanhar";
      });
    });
  } else {
    if (val === "acompanhar") {
      loggedInfoBox.style.display = "flex";
      loginInfoBox.style.display = "none";
    } else {
      loggedInfoBox.style.display = "none";
      loginInfoBox.style.display = "flex";
      loginInfoBox.querySelector("span").innerHTML =
        "Sua denúncia será <strong>anônima</strong>, mesmo você estando logado.";
    }
  }
});
const proximityGrid = document.getElementById("proximityGrid");
if (proximityGrid) {
  proximityGrid.querySelectorAll(".check-item").forEach((itemAtual) => {
    itemAtual.addEventListener("click", () => itemAtual.classList.toggle("checked"));
  });
}
lgpdConsent.addEventListener("change", () => {
  if (lgpdConsent.checked) lgpdError.style.display = "none";
});

/* Estado inicial do bloco de privacidade */
if (currentUser) {
  document.querySelectorAll("#linkGroup .radio-pill").forEach((p) => {
    p.classList.toggle("active", p.dataset.value === "acompanhar");
  });
  loggedEmail.textContent = currentUser.email;
  loggedInfoBox.style.display = "flex";
  loginInfoBox.style.display = "none";
  linkChoice = "acompanhar";
}

/* CONTADOR */
function updateCharCounter() {
  const len = descriptionInput.value.length;
  charCounter.textContent = `${len} / ${MAX_DESC}`;
  charCounter.classList.remove("warning", "ok");
  if (len === 0) return;
  if (len > MAX_DESC) charCounter.classList.add("warning");
  else charCounter.classList.add("ok");
}
descriptionInput.addEventListener("input", () => {
  updateCharCounter();
  if (descriptionInput.value.trim() && descriptionInput.value.length <= MAX_DESC)
    clearError(descriptionField);
});
updateCharCounter();

/* GOOGLE MAPS */
const MT_CENTER = {
  lat: -12.64,
  lng: -55.42,
};
const MT_ZOOM = 6;
let map, geocoder, autocomplete, marker;

/* Restaura o rascunho (se houver) imediatamente, sem depender do Google
   Maps ter carregado — assim os campos de texto/seleção voltam mesmo que
   o mapa demore, falhe ou nunca chame o callback. Só a coordenada do
   marcador (se existir) fica pendente até o mapa ficar pronto.
   IMPORTANTE: isso só pode rodar depois que "map" (acima) já foi
   declarado com let — chamar antes disso lança ReferenceError (TDZ)
   e a restauração falha silenciosamente. */
(function restaurarRascunhoInicial() {
  const restaurou = restaurarRascunho();
  if (restaurou) showToast("Rascunho restaurado. Continue de onde parou.");
})();
const fireIconSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="40" height="52" viewBox="0 0 40 52">
    <path d="M20 0C9 0 0 9 0 20c0 14 20 32 20 32s20-18 20-32C40 9 31 0 20 0z" fill="#e8622c"/>
    <circle cx="20" cy="20" r="10" fill="#ffffff"/>
    <text x="20" y="26" text-anchor="middle" font-size="14">🔥</text>
  </svg>`;
const darkStyle = [
  {
    elementType: "geometry",
    stylers: [
      {
        color: "#242f3e",
      },
    ],
  },
  {
    elementType: "labels.text.stroke",
    stylers: [
      {
        color: "#242f3e",
      },
    ],
  },
  {
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#746855",
      },
    ],
  },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#d59563",
      },
    ],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#d59563",
      },
    ],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [
      {
        color: "#263c3f",
      },
    ],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#6b9a76",
      },
    ],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [
      {
        color: "#38414e",
      },
    ],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [
      {
        color: "#212a37",
      },
    ],
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#9ca5b3",
      },
    ],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [
      {
        color: "#746855",
      },
    ],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [
      {
        color: "#1f2835",
      },
    ],
  },
  {
    featureType: "road.highway",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#f3d19c",
      },
    ],
  },
  {
    featureType: "transit",
    elementType: "geometry",
    stylers: [
      {
        color: "#2f3948",
      },
    ],
  },
  {
    featureType: "transit.station",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#d59563",
      },
    ],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [
      {
        color: "#17263c",
      },
    ],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [
      {
        color: "#515c6d",
      },
    ],
  },
  {
    featureType: "water",
    elementType: "labels.text.stroke",
    stylers: [
      {
        color: "#17263c",
      },
    ],
  },
];
function initApp() {
  geocoder = new google.maps.Geocoder();
  map = new google.maps.Map(document.getElementById("map"), {
    center: MT_CENTER,
    zoom: MT_ZOOM,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
    gestureHandling: "cooperative",
  });
  if (htmlEl.getAttribute("data-theme") === "dark")
    map.setOptions({
      styles: darkStyle,
    });
  map.addListener("click", (e) => {
    setMarker(e.latLng.lat(), e.latLng.lng(), {
      reverse: true,
      overwrite: true,
    });
  });
  if (google.maps.places?.Autocomplete) {
    autocomplete = new google.maps.places.Autocomplete(locationSearch, {
      componentRestrictions: {
        country: "br",
      },
      fields: ["address_components", "formatted_address", "geometry", "name"],
      bounds: {
        south: -18.1,
        west: -61.7,
        north: -7.3,
        east: -50.2,
      },
      strictBounds: false,
    });
    autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      if (!place.geometry || !place.geometry.location) return;
      geocodeRequest++;
      const incomplete = fillAddressFromPlace(place, {
        overwrite: true,
      });
      const lat = place.geometry.location.lat();
      const lng = place.geometry.location.lng();
      map.setZoom(15);
      map.panTo({
        lat,
        lng,
      });
      setMarker(lat, lng, {
        fillInput: false,
      });
      if (!city.value.trim())
        reverseGeocode(lat, lng, {
          overwrite: false,
        });
      showToast(
        incomplete
          ? "Ponto selecionado. Se souber, acrescente uma referência para ajudar a equipe."
          : "Endereço preenchido. Confira os dados antes de enviar.",
      );
    });
    locationSearch.addEventListener("keydown", (evento) => {
      if (
        evento.key === "Enter" &&
        [...document.querySelectorAll(".pac-container")].some((el) => el.offsetHeight > 0)
      ) {
        evento.preventDefault();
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
  if (!rascunhoJaRestaurado) {
    const restaurou = restaurarRascunho();
    if (restaurou) showToast("Rascunho restaurado. Continue de onde parou.");
    /* O GPS é solicitado somente pelo botão, para não confundir a
       posição de quem relata com o local da ocorrência. */
  }
}
function getMunicipalityComponent(places) {
  const components = (Array.isArray(places) ? places : [places]).flatMap(
    (place) => place?.address_components || [],
  );
  // No Brasil, o município costuma vir no nível administrativo 2.
  // Ele pode estar em outro resultado, separado do endereço da rua.
  for (const type of ["administrative_area_level_2", "locality", "postal_town"]) {
    const component = components.find((c) => c.types?.includes(type) && c.long_name);
    if (component)
      return {
        ...component,
        types: ["administrative_area_level_2"],
      };
  }
  return null;
}
function fillAddressFromPlace(place, { overwrite = false } = {}) {
  const comps = place.address_components || [];
  const googleUF = comps.find((c) => c.types?.includes("administrative_area_level_1"))?.short_name;
  const ufInput = document.getElementById("reportUf");
  if (ufInput && AQ.cidadesPorUF[googleUF] && (overwrite || !city.value.trim()))
    ufInput.value = googleUF;
  const get = (type) => comps.find((c) => c.types.includes(type))?.long_name || "";
  const route = get("route");
  const routeType = /^(BR|MT)[ -]?\d/i.test(route)
    ? "rodovia"
    : /^avenida\b/i.test(route)
      ? "avenida"
      : /^estrada\b/i.test(route)
        ? "estrada"
        : route
          ? "rua"
          : "";
  const campos = [
    [streetType, routeType],
    [streetName, route],
    [streetNumber, get("street_number")],
    [neighborhood, get("sublocality_level_1") || get("sublocality") || get("neighborhood")],
    [city, getMunicipalityComponent(place)?.long_name || ""],
  ];
  campos.forEach(([campo, valor]) => {
    if (overwrite || !campo.value) campo.value = valor;
    if (campo.value) campo.closest(".field")?.classList.remove("error");
  });
  if (
    overwrite ||
    !city.value.trim() ||
    city.value === getMunicipalityComponent(place)?.long_name
  ) {
    AQ.definirLocalidade(ufInput, city, {
      municipio: city.value,
      uf: googleUF || "",
    });
  } else city.aqMunicipio?.sync(true);
  if (place.formatted_address) locationSearch.value = place.formatted_address;
  return !city.value.trim() || !(streetName.value.trim() || reference.value.trim());
}
function setMarker(lat, lng, { fillInput = true, reverse = false, overwrite = false } = {}) {
  const pos = {
    lat,
    lng,
  };
  if (marker) {
    marker.setPosition(pos);
  } else {
    marker = new google.maps.Marker({
      map,
      position: pos,
      draggable: true,
      animation: google.maps.Animation.DROP,
      icon: {
        url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(fireIconSvg),
        scaledSize: new google.maps.Size(40, 52),
        anchor: new google.maps.Point(20, 52),
      },
    });
    marker.addListener("dragend", (e) => {
      const p = {
        lat: e.latLng.lat(),
        lng: e.latLng.lng(),
      };
      updateCoords(p.lat, p.lng);
      reverseGeocode(p.lat, p.lng, {
        overwrite: true,
      });
    });
  }
  updateCoords(lat, lng);
  if (fillInput) locationSearch.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  if (reverse)
    reverseGeocode(lat, lng, {
      overwrite,
    });
}
function updateCoords(lat, lng) {
  coordReadout.innerHTML = `
    <i data-lucide="crosshair"></i>
    <span>Ponto selecionado: <strong>${lat.toFixed(5)}, ${lng.toFixed(5)}</strong></span>`;
  latReadout.textContent = lat.toFixed(6);
  lngReadout.textContent = lng.toFixed(6);
  lucide.createIcons();
}
function clearMarker() {
  geocodeRequest++;
  pendingCoords = null;
  pendingAddressFill = false;
  if (marker) {
    marker.setMap(null);
    marker = null;
  }
  coordReadout.innerHTML = `<i data-lucide="crosshair"></i><span>Nenhum ponto selecionado no mapa</span>`;
  latReadout.textContent = "—";
  lngReadout.textContent = "—";
  lucide.createIcons();
}
let geocodeRequest = 0;
function reverseGeocode(lat, lng, { overwrite = false } = {}) {
  if (!geocoder) {
    showToast("GPS obtido. Preencha o endereço manualmente enquanto o mapa carrega.");
    return;
  }
  const requisicao = ++geocodeRequest;
  geocoder.geocode(
    {
      location: {
        lat,
        lng,
      },
    },
    (results, situacaoLocal) => {
      if (requisicao !== geocodeRequest) return;
      if (situacaoLocal === "OK" && results?.[0]) {
        const municipality = getMunicipalityComponent(results);
        const place = {
          ...results[0],
          address_components: [
            ...(results[0].address_components || []).filter(
              (c) =>
                !c.types?.includes("administrative_area_level_2") &&
                !c.types?.includes("locality") &&
                !c.types?.includes("postal_town"),
            ),
            ...(municipality ? [municipality] : []),
            ...(!(results[0].address_components || []).some((c) =>
              c.types?.includes("administrative_area_level_1"),
            )
              ? results
                  .flatMap((r) => r.address_components || [])
                  .filter((c) => c.types?.includes("administrative_area_level_1"))
                  .slice(0, 1)
              : []),
          ],
        };
        const incomplete = fillAddressFromPlace(place, {
          overwrite,
        });
        if (!city.value.trim()) {
          showToast(
            "Ponto localizado, mas o Google não informou o município. Se souber, preencha esse campo manualmente.",
          );
          return;
        }
        showToast(
          incomplete
            ? "Ponto localizado. Se souber, acrescente uma referência para ajudar a equipe."
            : "Endereço preenchido. Confira os dados antes de enviar.",
        );
      } else
        showToast(
          "Coordenadas obtidas, mas o endereço não foi encontrado. Preencha os campos manualmente.",
        );
    },
  );
}
clearMarkerBtn.addEventListener("click", clearMarker);
centerMTBtn.addEventListener("click", () => {
  if (map) {
    map.setCenter(MT_CENTER);
    map.setZoom(MT_ZOOM);
  }
});
gpsBtn.addEventListener("click", async () => {
  if (!window.AQLocation) {
    showToast("GPS indisponível. Informe o endereço ou marque o mapa.");
    return;
  }
  gpsBtn.disabled = true;
  gpsBtn.setAttribute("aria-busy", "true");
  const original = gpsBtn.innerHTML;
  gpsBtn.textContent = "Obtendo localização...";
  try {
    const position = await window.AQLocation.request();
    if (!position) return;
    const lat = position.latitude,
      lng = position.longitude;
    if (map) {
      map.setZoom(15);
      map.panTo({
        lat,
        lng,
      });
      setMarker(lat, lng, {
        reverse: true,
        overwrite: true,
      });
    } else {
      pendingCoords = {
        latitude: lat,
        longitude: lng,
      };
      pendingAddressFill = true;
      updateCoords(lat, lng);
      locationSearch.value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      showToast(
        "Ponto selecionado. O endereço será preenchido quando o mapa carregar; você também pode preenchê-lo manualmente.",
      );
    }
  } catch (erroLocal) {
    showToast(
      erroLocal.code === 1
        ? "Localização não permitida. Informe o endereço ou marque o mapa."
        : "GPS indisponível no momento. Informe o endereço ou marque o mapa.",
    );
  } finally {
    gpsBtn.disabled = false;
    gpsBtn.removeAttribute("aria-busy");
    gpsBtn.innerHTML = original;
    lucide.createIcons();
  }
});

/* ===== ANEXOS: regras de upload ===== */
const MAX_ARQUIVOS = 5;
const MAX_BYTES_ARQ = 25 * 1024 * 1024;
const TIPOS_ACEITOS = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"];
function validarArquivos() {
  const files = Array.from(mediaInput.files || []);
  const erroEl = document.getElementById("mediaError");
  const problemas = [];
  if (files.length > MAX_ARQUIVOS) {
    problemas.push(`Selecione no máximo ${MAX_ARQUIVOS} arquivos (você escolheu ${files.length}).`);
  }
  files.forEach((f) => {
    if (TIPOS_ACEITOS.indexOf(f.type) === -1) {
      problemas.push(`"${f.name}": formato não aceito (use JPG, PNG, WEBP, MP4 ou MOV).`);
    } else if (f.size > MAX_BYTES_ARQ) {
      problemas.push(
        `"${f.name}": ${AQ.formatBytes(f.size)} — o limite é ${AQ.formatBytes(MAX_BYTES_ARQ)} por arquivo.`,
      );
    }
  });
  if (erroEl) {
    erroEl.textContent = problemas[0] || "";
    erroEl.classList.toggle("show", problemas.length > 0);
  }
  return {
    ok: problemas.length === 0,
    problemas,
    files,
  };
}
function arquivoInvalido(f) {
  return TIPOS_ACEITOS.indexOf(f.type) === -1 || f.size > MAX_BYTES_ARQ;
}
function renderListaArquivos() {
  const lista = document.getElementById("fileList");
  const totalRegistros = document.getElementById("fileTotal");
  const files = Array.from(mediaInput.files || []);
  const uploadTitle = document.querySelector(".upload-title");
  if (!files.length) {
    lista.innerHTML = "";
    totalRegistros.textContent = "";
    uploadTitle.textContent = "Clique para enviar imagens ou vídeos";
    document.querySelector(".upload").style.borderColor = "var(--input-border)";
    return;
  }
  uploadTitle.textContent =
    files.length === 1 ? "1 arquivo selecionado" : `${files.length} arquivos selecionados`;
  document.querySelector(".upload").style.borderColor = "var(--orange)";
  lista.innerHTML = files
    .map(
      (f) => `
    <li class="${arquivoInvalido(f) ? "invalido" : ""}">
      <i data-lucide="${f.type.startsWith("video") ? "video" : "image"}"></i>
      <span class="fname">${AQ.esc(f.name)}</span>
      <span class="fsize">${AQ.formatBytes(f.size)}</span>
    </li>`,
    )
    .join("");
  const soma = files.reduce((acc, f) => acc + f.size, 0);
  totalRegistros.textContent = `${files.length} de ${MAX_ARQUIVOS} arquivos • ${AQ.formatBytes(soma)} no total`;
  lucide.createIcons();
}
mediaInput.addEventListener("change", () => {
  renderListaArquivos();
  validarArquivos();
});

/* VALIDAÇÃO */
function markError(fieldEl) {
  fieldEl.classList.add("error");
}
function clearError(fieldEl) {
  fieldEl.classList.remove("error");
}
[streetType, streetName, streetNumber, neighborhood, city].forEach((el) => {
  el.addEventListener("input", () => clearError(el.closest(".field")));
  el.addEventListener("change", () => clearError(el.closest(".field")));
});
document
  .getElementById("access")
  .addEventListener("change", (e) => clearError(e.target.closest(".field")));
function getReportCoords() {
  let coords = pendingCoords;
  if (marker) {
    const pos = marker.getPosition();
    coords = {
      latitude: pos.lat(),
      longitude: pos.lng(),
    };
  }
  if (
    !coords ||
    !Number.isFinite(coords.latitude) ||
    !Number.isFinite(coords.longitude) ||
    Math.abs(coords.latitude) > 90 ||
    Math.abs(coords.longitude) > 180
  )
    return null;
  return coords;
}
function validateForm() {
  const erros = [];
  [
    descriptionField,
    ...[
      "streetTypeField",
      "streetNameField",
      "streetNumberField",
      "neighborhoodField",
      "cityField",
      "accessField",
    ].map((id) => document.getElementById(id)),
  ].forEach(clearError);
  if (
    (!descriptionInput.value.trim() && !window.FFAudio?.has()) ||
    descriptionInput.value.length > MAX_DESC
  ) {
    markError(descriptionField);
    erros.push(descriptionField);
  }
  if (!getReportCoords()) {
    if (
      !document.getElementById("reportUf").value ||
      !AQ.municipio(city.value, document.getElementById("reportUf").value)
    ) {
      const campoAtual = document.getElementById("cityField");
      markError(campoAtual);
      erros.push(campoAtual);
    }
    if (!streetName.value.trim() && !reference.value.trim()) {
      const campoAtual = document.getElementById("streetNameField");
      markError(campoAtual);
      erros.push(campoAtual);
    }
  }
  [
    {
      grupo: "typeChips",
      erro: "typeError",
      selector: ".chip.active",
    },
    {
      grupo: "riskGroup",
      erro: "riskError",
      selector: ".radio-pill.active",
    },
  ].forEach(({ grupo, erro, selector }) => {
    const grupoLocal = document.getElementById(grupo),
      msg = document.getElementById(erro);
    const faltantes = !grupoLocal.querySelector(selector);
    grupoLocal.classList.toggle("error", faltantes);
    msg.classList.toggle("show", faltantes);
    if (faltantes) erros.push(grupoLocal);
  });
  if (!validarArquivos().ok) erros.push(document.getElementById("mediaError"));
  return {
    ok: erros.length === 0,
    errors: erros,
  };
}

/* GERA PROTOCOLO NÃO-SEQUENCIAL */
function gerarProtocoloFront() {
  const ano = new Date().getFullYear();
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let sufixo = "";
  for (let i = 0; i < 6; i++) sufixo += chars[Math.floor(Math.random() * chars.length)];
  return `QMD-${ano}-${sufixo}`;
}

/* ===== PERSISTÊNCIA DO FORMULÁRIO (rascunho) ===== */

async function salvarRascunho() {
  if (!reportForm) return;
  const getActive = (id) =>
    document.querySelector(`#${id} .chip.active, #${id} .radio-pill.active`)?.dataset.value || null;
  const getChecked = (id) =>
    Array.from(document.getElementById(id)?.querySelectorAll(".check-item.checked") || []).map(
      (i) => i.dataset.value,
    );
  let coords = pendingCoords;
  if (marker) {
    const pos = marker.getPosition();
    coords = {
      latitude: pos.lat(),
      longitude: pos.lng(),
    };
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
    uf: document.getElementById("reportUf").value,
    referencia: reference.value,
    lgpdAceito: lgpdConsent.checked,
    coordenadas: coords,
    _salvoEm: Date.now(),
  };
  try {
    await window.FFAudio?.saveDraft();
    sessionStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(draft));
  } catch (e) {
    console.warn("[draft] não foi possível salvar:", e);
    throw e;
  }
}
function restaurarRascunho() {
  try {
    const raw = sessionStorage.getItem(FORM_DRAFT_KEY);
    if (!raw) return false;
    const draft = JSON.parse(raw);
    if (Date.now() - (draft._salvoEm || 0) > DRAFT_TTL_MS) {
      sessionStorage.removeItem(FORM_DRAFT_KEY);
      return false;
    }
    const setActive = (id, valor) => {
      if (!valor) return;
      const el = document.querySelector(`#${id} [data-value="${valor}"]`);
      if (el) {
        const recipiente = document.getElementById(id);
        if (recipiente) {
          recipiente
            .querySelectorAll(".chip, .radio-pill")
            .forEach((c) => c.classList.remove("active"));
        }
        el.classList.add("active");
      }
    };
    setActive("typeChips", draft.tipo);
    setActive("severityChips", draft.gravidade);
    setActive("situationGroup", draft.situacao);
    setActive("teamGroup", draft.equipe);
    setActive("linkGroup", draft.link);
    /* Atualiza também linkChoice e os avisos de privacidade pelo mesmo
       evento usado na seleção manual. Só alterar a classe não atualiza
       o estado utilizado no envio. */
    if (draft.link) {
      const selectedLink = document.querySelector("#linkGroup .radio-pill.active");
      if (selectedLink) selectedLink.click();
    }
    if (draft.risco) {
      const riskPill = document.querySelector(`#riskGroup [data-value="${draft.risco}"]`);
      if (riskPill) {
        document
          .querySelectorAll("#riskGroup .radio-pill")
          .forEach((p) => p.classList.remove("active"));
        riskPill.classList.add("active");
        riskChoice = draft.risco;
        riskBlock.classList.toggle("has-risk", draft.risco === "sim");
      }
    }
    if (Array.isArray(draft.proximoDe) && draft.proximoDe.length) {
      draft.proximoDe.forEach((val) => {
        const itemAtual = document.querySelector(`#proximityGrid [data-value="${val}"]`);
        if (itemAtual) itemAtual.classList.add("checked");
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
    AQ.definirLocalidade(document.getElementById("reportUf"), city, {
      municipio: draft.municipio || "",
      uf: draft.uf || (!draft.municipio ? "MT" : ""),
    });
    reference.value = draft.referencia || "";
    lgpdConsent.checked = !!draft.lgpdAceito;

    /* As coordenadas dependem do Google Maps já estar pronto. Se o mapa
       ainda não carregou (ou nunca chega a carregar), guardamos a
       coordenada pendente para aplicar depois — os outros campos do
       formulário já foram restaurados de qualquer forma. */
    if (draft.coordenadas && draft.coordenadas.latitude != null) {
      if (mapPronto && map && window.google && window.google.maps) {
        try {
          setMarker(draft.coordenadas.latitude, draft.coordenadas.longitude, {
            fillInput: false,
          });
          map.setCenter({
            lat: draft.coordenadas.latitude,
            lng: draft.coordenadas.longitude,
          });
          map.setZoom(15);
        } catch (e) {
          /* ignora */
        }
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
function limparRascunho() {
  window.FFAudio?.deleteDraft();
  sessionStorage.removeItem(FORM_DRAFT_KEY);
}

/* SUBMIT: texto OU áudio. A gravação é persistida antes do registro. */
let envioEmAndamento = false,
  denunciaSalva = false;
reportForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (envioEmAndamento || denunciaSalva) return;
  envioEmAndamento = true;
  const submitBtn = reportForm.querySelector('button[type="submit"]');
  try {
    await window.FFAudio?.ready;
    if (window.FFAudio?.isRecording()) {
      showToast("Pare a gravação e confira seu áudio antes de enviar.");
      return;
    }
    const consentMissing = !lgpdConsent.checked;
    lgpdError.style.display = consentMissing ? "block" : "none";
    const { ok, errors: erros } = validateForm();
    if (!ok || consentMissing) {
      showToast("Confira os campos indicados antes de enviar.");
      if (erros[0]) {
        const destino = erros[0];
        let pai = destino.parentElement;
        while (pai) {
          if (pai.tagName === "DETAILS") pai.open = true;
          pai = pai.parentElement;
        }
        destino.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        destino.querySelector("input,select,textarea,button")?.focus();
      } else if (consentMissing) {
        lgpdConsent.focus();
      }
      return;
    }
    if (linkChoice === "acompanhar" && !currentUser) {
      await salvarRascunho();
      showToast("Faça login para acompanhar. Seus dados foram salvos.");
      setTimeout(() => {
        window.location.href = "entrar.html?redirect=denuncia&motivo=acompanhar";
      }, 1200);
      return;
    }
    const getActive = (id) =>
      document.querySelector(`#${id} .chip.active, #${id} .radio-pill.active`)?.dataset.value ||
      null;
    const getChecked = (id) =>
      Array.from(document.getElementById(id)?.querySelectorAll(".check-item.checked") || []).map(
        (i) => i.dataset.value,
      );
    const coords = getReportCoords();
    const protocol = gerarProtocoloFront();
    const chosenCity = document.getElementById("reportUf").value
      ? AQ.municipio(city.value, document.getElementById("reportUf").value)
      : null;
    const novaDenuncia = {
      protocolo: protocol,
      userEmail: linkChoice === "acompanhar" && currentUser ? currentUser.email : null,
      anonima: !(linkChoice === "acompanhar" && currentUser),
      status: "pendente",
      criadaEm: Date.now(),
      tipo: getActive("typeChips"),
      gravidade: getActive("severityChips"),
      situacao: getActive("situationGroup"),
      descricao: descriptionInput.value.trim() || null,
      riscoAVida:
        (riskChoice || getActive("riskGroup")) === "nao-sei"
          ? null
          : (riskChoice || getActive("riskGroup")) === "sim",
      riscoAVidaResposta: riskChoice || getActive("riskGroup"),
      proximoDe: getChecked("proximityGrid"),
      acesso: document.getElementById("access").value || null,
      equipeNoLocal: getActive("teamGroup"),
      endereco: {
        tipoVia: streetType.value || null,
        nomeVia: streetName.value.trim() || null,
        numeroOuKm: streetNumber.value.trim() || null,
        bairro: neighborhood.value.trim() || null,
        municipio: chosenCity?.nome || null,
        uf: chosenCity?.uf || null,
        codigoIbge: chosenCity?.id || null,
        pontoReferencia: reference.value.trim() || null,
        coordenadas: coords,
      },
      contato: document.getElementById("contact").value || null,
      arquivos: mediaInput.files.length,
      privacidade: {
        termosVersao: "frontend-v1",
        aceitoEm: Date.now(),
      },
      historico: [
        {
          status: "pendente",
          data: Date.now(),
          nota: "Denúncia registrada no sistema e aguardando triagem.",
        },
      ],
    };
    submitBtn.disabled = true;
    submitBtn.setAttribute("aria-busy", "true");
    submitBtn.dataset.originalLabel ||= submitBtn.textContent;
    submitBtn.textContent = "Salvando denúncia…";
    novaDenuncia.audio = (await window.FFAudio?.save(protocol)) || null;
    const all = AQServices.reports.list();
    if (novaDenuncia.anonima) await window.AQVinculo?.prepare(novaDenuncia);
    all.push(novaDenuncia);
    AQServices.reports.save(all);
    denunciaSalva = true;
    limparRascunho();
    showToast("Denúncia registrada. Obrigado por informar a ocorrência.");
    setTimeout(() => {
      window.location.href = novaDenuncia.userEmail
        ? "minhas-denuncias.html"
        : "acompanhar.html?enviada=1";
    }, 1200);
  } catch (erroLocal) {
    showToast(erroLocal.message || "Não foi possível salvar. Seus dados continuam no formulário.");
  } finally {
    envioEmAndamento = false;
    submitBtn.removeAttribute("aria-busy");
    if (submitBtn.dataset.originalLabel) submitBtn.textContent = submitBtn.dataset.originalLabel;
    if (!denunciaSalva) submitBtn.disabled = false;
  }
});

/* CANCELAR */
cancelBtn.addEventListener("click", () => {
  window.FFAudio?.clear();
  limparRascunho();
  reportForm.reset();
  clearMarker();
  if (map) {
    map.setCenter(MT_CENTER);
    map.setZoom(MT_ZOOM);
  }
  document.querySelectorAll("#typeChips .chip").forEach((c) => c.classList.remove("active"));
  document.querySelectorAll("#severityChips .chip").forEach((c) => c.classList.remove("active"));
  document
    .querySelectorAll("#situationGroup .radio-pill")
    .forEach((p) => p.classList.toggle("active", p.dataset.value === "nao-sei"));
  document
    .querySelectorAll("#teamGroup .radio-pill")
    .forEach((p, i) => p.classList.toggle("active", i === 2));
  document.querySelectorAll("#riskGroup .radio-pill").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll("#linkGroup .radio-pill").forEach((p) => {
    p.classList.toggle("active", p.dataset.value === (currentUser ? "acompanhar" : "anonima"));
  });
  document.querySelectorAll(".check-item").forEach((i) => i.classList.remove("checked"));
  document.getElementById("access").value = "";
  riskBlock.classList.remove("has-risk");
  lgpdConsent.checked = false;
  lgpdError.style.display = "none";
  document.querySelectorAll(".field.error").forEach((f) => f.classList.remove("error"));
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
    try {
      initApp();
    } catch (e) {
      console.warn(e);
    }
  }
}, 5000);
