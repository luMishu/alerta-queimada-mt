lucide.createIcons();

/* ============== UTILS ============== */
const toast = document.getElementById("toast");
function showToast(m){ toast.textContent=m; toast.classList.add("show");
  clearTimeout(window.tt); window.tt=setTimeout(()=>toast.classList.remove("show"),3000); }

const htmlEl = document.documentElement;
const mainNav=document.getElementById("mainNav"), menuBtn=document.getElementById("menuBtn");
menuBtn.addEventListener("click",()=>{ const o=mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded",o?"true":"false"); });

/* ============== SESSÃO DO OPERADOR ============== */
/* O avatar/menu vem de js/user-menu.js — esta página não escreve
   mais em #navUserSlot. Aqui só resolvemos quem está logado e o
   que essa pessoa pode fazer. */
const operador = JSON.parse(localStorage.getItem("operador") || "null")
              || JSON.parse(localStorage.getItem("admin") || "null");

if(!operador){
  // Sem sessão de bombeiro/admin → volta para o login
  setTimeout(() => { window.location.href = "login.html"; }, 200);
}

/* Só bombeiro e admin alteram status de ocorrência. Qualquer outro
   perfil (ou sessão inativa) fica em modo somente leitura. */
function podeAtualizarStatus(){
  if(!operador) return false;
  if(operador.ativo === false) return false;
  return operador.perfil === "bombeiro" || operador.perfil === "admin";
}

lucide.createIcons();

/* ============== MAPAS DE STATUS ============== */
const STATUS_MAP={
  pendente:     { label:"Pendente",     cls:"badge-pendente",  icon:"clock",           color:"#f59e0b" },
  analise:      { label:"Em análise",   cls:"badge-analise",   icon:"search",          color:"#3b82f6" },
  em_andamento: { label:"Em andamento", cls:"badge-andamento", icon:"truck",           color:"#e8622c" },
  concluida:    { label:"Concluída",    cls:"badge-concluida", icon:"check-circle-2",  color:"#22c55e" },
  invalida:     { label:"Inválida",     cls:"badge-invalida",  icon:"x-circle",        color:"#dc2626" }
};
const SEV_MAP={
  "pequeno":{label:"Pequeno",cls:"sev-pequeno",weight:1},
  "medio":{label:"Médio",cls:"sev-medio",weight:2},
  "grande":{label:"Grande",cls:"sev-grande",weight:3},
  "muito-grande":{label:"Muito grande",cls:"sev-muito-grande",weight:4}
};
const TYPE_LABEL={"queimada":"Queimada","fumaca":"Fumaça densa","fogo-controlado":"Fogo controlado"};

/* ============== DADOS ============== */
let allReports = JSON.parse(localStorage.getItem("reports")||"[]");

function saveReports(){ localStorage.setItem("reports",JSON.stringify(allReports)); }

function fmtDate(ts){
  if(ts===null||ts===undefined||ts==="") return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if(isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric"})+
         " "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}

/* ============== FILTROS ============== */
let fStatus="", fSeverity="", fSearch="", fSort="recent";

function filtered(){
  let arr=[...allReports];
  if(fStatus) arr=arr.filter(r=>r.status===fStatus);
  if(fSeverity) arr=arr.filter(r=>r.gravidade===fSeverity);
  if(fSearch){
    const q=fSearch.toLowerCase();
    arr=arr.filter(r=>
      (r.protocolo||"").toLowerCase().includes(q) ||
      (r.descricao||"").toLowerCase().includes(q) ||
      (r.endereco?.municipio||"").toLowerCase().includes(q) ||
      (r.endereco?.bairro||"").toLowerCase().includes(q) ||
      (r.endereco?.nomeVia||"").toLowerCase().includes(q)
    );
  }
  if(fSort==="recent") arr.sort((a,b)=>b.criadaEm-a.criadaEm);
  else if(fSort==="old") arr.sort((a,b)=>a.criadaEm-b.criadaEm);
  else if(fSort==="severity") arr.sort((a,b)=>(SEV_MAP[b.gravidade]?.weight||0)-(SEV_MAP[a.gravidade]?.weight||0));
  return arr;
}

function renderStats(){
  const t=allReports.length;
  const p=allReports.filter(r=>r.status==="pendente").length;
  const a=allReports.filter(r=>r.status==="analise").length;
  const e=allReports.filter(r=>r.status==="em_andamento").length;
  const c=allReports.filter(r=>r.status==="concluida").length;
  document.getElementById("sTotal").textContent=t;
  document.getElementById("sPend").textContent=p;
  document.getElementById("sAna").textContent=a;
  document.getElementById("sAnd").textContent=e;
  document.getElementById("sConc").textContent=c;
}

function renderTable(){
  const body=document.getElementById("tableBody");
  const wrap=document.getElementById("tableWrap");
  const empty=document.getElementById("emptyState");
  const rows=filtered();

  if(rows.length===0){
    wrap.style.display="none"; empty.style.display="block";
    lucide.createIcons(); return;
  }
  wrap.style.display="block"; empty.style.display="none";

  body.innerHTML=rows.map(r=>{
    const st=STATUS_MAP[r.status]||STATUS_MAP.pendente;
    const sv=SEV_MAP[r.gravidade]||{label:"Não informada",cls:"",weight:0};
    const tipo=TYPE_LABEL[r.tipo]||"Ocorrência";
    const mun=r.endereco?.municipio||"—";
    const bairro=r.endereco?.bairro||"";
    return `
      <tr data-id="${AQ.esc(r.protocolo)}">
        <td><span class="td-protocol">${AQ.esc(r.protocolo)}</span></td>
        <td>
          <span class="td-title">${AQ.esc(tipo)}</span>
          <span class="td-sub">${AQ.esc((r.descricao||"").substring(0,42))}${(r.descricao||"").length>42?"…":""}</span>
        </td>
        <td>
          <span class="td-title">${AQ.esc(mun)}</span>
          <span class="td-sub">${AQ.esc(bairro)}</span>
        </td>
        <td><span class="severity"><span class="severity-dot ${sv.cls}"></span>${sv.label}</span></td>
        <td><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></td>
        <td><span class="td-sub">${fmtDate(r.criadaEm)}</span></td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-action="open" data-id="${AQ.esc(r.protocolo)}" title="Ver detalhes">
              <i data-lucide="eye"></i>
            </button>
          </div>
        </td>
      </tr>`;
  }).join("");

  body.querySelectorAll('tr[data-id]').forEach(tr=>{
    tr.addEventListener("click",(e)=>{
      if(e.target.closest("button")) return;
      openDetails(tr.dataset.id);
    });
  });
  body.querySelectorAll('[data-action="open"]').forEach(b=>{
    b.addEventListener("click",(e)=>{ e.stopPropagation(); openDetails(b.dataset.id); });
  });
  lucide.createIcons();
}

/* ============== MODAL ============== */
const modalOverlay=document.getElementById("modalOverlay");
const modalBody=document.getElementById("modalBody");
const modalProtocol=document.getElementById("modalProtocol");
let currentProtocol=null;

function openDetails(protocol){
  const r=allReports.find(x=>x.protocolo===protocol);
  if(!r) return;
  currentProtocol=protocol;
  const st=STATUS_MAP[r.status]||STATUS_MAP.pendente;
  const sv=SEV_MAP[r.gravidade]||{label:"Não informada",cls:"",weight:0};
  const historico=r.historico||[{status:"pendente",data:r.criadaEm,nota:"Denúncia registrada."}];

  modalProtocol.textContent=r.protocolo||"—";
  modalBody.innerHTML=`
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></div></div>
      <div class="info-item"><div class="label">Gravidade</div><div class="value">${AQ.esc(sv.label)}</div></div>
      <div class="info-item"><div class="label">Tipo</div><div class="value">${AQ.esc(TYPE_LABEL[r.tipo]||"—")}</div></div>
      <div class="info-item"><div class="label">Registrada</div><div class="value">${fmtDate(r.criadaEm)}</div></div>
      <div class="info-item" style="grid-column:1/-1"><div class="label">Local</div><div class="value">${r.endereco?AQ.esc(`${r.endereco.tipoVia||""} ${r.endereco.nomeVia||""}, ${r.endereco.numeroOuKm||""} — ${r.endereco.bairro||""}, ${r.endereco.municipio||""}`):"—"}</div></div>
      ${r.endereco?.coordenadas?`<div class="info-item" style="grid-column:1/-1"><div class="label">Coordenadas</div><div class="value" style="font-family:monospace">${r.endereco.coordenadas.latitude.toFixed(5)}, ${r.endereco.coordenadas.longitude.toFixed(5)}</div></div>`:""}
      <div class="info-item" style="grid-column:1/-1"><div class="label">Descrição</div><div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao)||"—"}</div></div>
      <div class="info-item"><div class="label">Risco à vida</div><div class="value">${r.riscoAVida===true?"Sim":r.riscoAVida===false?"Não":"Não sei"}</div></div>
      <div class="info-item"><div class="label">Acesso</div><div class="value">${AQ.esc(r.acesso)||"—"}</div></div>
    </div>

    <h4 style="font-size:13px;font-weight:800;margin:20px 0 10px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">Atualizar status</h4>
    <div class="field">
      <label for="newStatus">Novo status</label>
      <select id="newStatus">
        <option value="pendente" ${r.status==="pendente"?"selected":""}>Pendente</option>
        <option value="analise" ${r.status==="analise"?"selected":""}>Em análise</option>
        <option value="em_andamento" ${r.status==="em_andamento"?"selected":""}>Em andamento</option>
        <option value="concluida" ${r.status==="concluida"?"selected":""}>Concluída</option>
        <option value="invalida" ${r.status==="invalida"?"selected":""}>Inválida</option>
      </select>
    </div>
    <div class="field">
      <label for="newNote">Observação <span style="color:var(--muted);font-weight:500">(opcional)</span></label>
      <textarea id="newNote" placeholder="Descreva a ação tomada, equipe designada, etc."></textarea>
    </div>
    <button class="btn btn-primary" id="saveStatusBtn" style="width:100%;justify-content:center">
      <i data-lucide="save"></i> Salvar atualização
    </button>

    <h4 style="font-size:13px;font-weight:800;margin:22px 0 10px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">Histórico</h4>
    <div class="timeline">
      ${historico.map((h,i)=>`
        <div class="tl-item">
          <div class="tl-dot"></div>
          <div class="tl-content">
            <p class="tl-status">${AQ.esc(STATUS_MAP[h.status]?.label||h.status)}</p>
            <p class="tl-date">${fmtDate(h.data)}</p>
            ${h.nota?`<p class="tl-note">${AQ.esc(h.nota)}</p>`:""}
          </div>
        </div>`).join("")}
    </div>
  `;
  modalOverlay.classList.add("open");
  document.body.style.overflow="hidden";
  lucide.createIcons();

  const btnSalvar=document.getElementById("saveStatusBtn");
  if(!podeAtualizarStatus()){
    btnSalvar.disabled=true;
    btnSalvar.title="Seu perfil não tem permissão para alterar o status.";
    btnSalvar.style.opacity=".55";
    btnSalvar.style.cursor="not-allowed";
  }

  btnSalvar.addEventListener("click",()=>{
    /* Checa de novo na hora do clique: o admin pode ter desativado a
       conta entre a abertura do modal e o salvamento. */
    if(!podeAtualizarStatus()){
      showToast("Você não tem permissão para atualizar esta ocorrência.");
      return;
    }
    const ns=document.getElementById("newStatus").value;
    const nt=document.getElementById("newNote").value.trim();
    const idx=allReports.findIndex(x=>x.protocolo===currentProtocol);
    if(idx<0) return;
    const old=allReports[idx].status;
    if(ns!==old || nt){
      allReports[idx].status=ns;
      allReports[idx].historico=allReports[idx].historico||[{status:"pendente",data:allReports[idx].criadaEm,nota:"Denúncia registrada."}];
      allReports[idx].historico.push({status:ns,data:Date.now(),nota:nt||`Status alterado para "${STATUS_MAP[ns].label}".`});
      saveReports();
      showToast("Ocorrência atualizada!");
      renderStats(); refreshAll(); closeModal();
    } else {
      showToast("Nenhuma alteração para salvar.");
    }
  });
}

function closeModal(){ modalOverlay.classList.remove("open"); document.body.style.overflow=""; }
document.getElementById("modalClose").addEventListener("click",closeModal);
document.getElementById("modalCloseBtn").addEventListener("click",closeModal);
modalOverlay.addEventListener("click",(e)=>{ if(e.target===modalOverlay) closeModal(); });
document.addEventListener("keydown",(e)=>{ if(e.key==="Escape") closeModal(); });

/* ============== MAPA DE CALOR ============== */
const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM = 6;

const MT_CITIES_COORDS = {
  "Cuiabá":{lat:-15.60,lng:-56.10}, "Várzea Grande":{lat:-15.65,lng:-56.13},
  "Rondonópolis":{lat:-16.47,lng:-54.63}, "Sinop":{lat:-11.86,lng:-55.50},
  "Tangará da Serra":{lat:-14.62,lng:-57.49}, "Cáceres":{lat:-16.07,lng:-57.68},
  "Sorriso":{lat:-12.54,lng:-55.71}, "Lucas do Rio Verde":{lat:-13.05,lng:-55.91},
  "Barra do Garças":{lat:-15.89,lng:-52.26}, "Primavera do Leste":{lat:-15.55,lng:-54.28},
  "Alta Floresta":{lat:-9.87,lng:-56.08}, "Colíder":{lat:-10.81,lng:-55.45},
  "Juína":{lat:-11.42,lng:-58.76}, "Pontes e Lacerda":{lat:-15.22,lng:-59.33},
  "Nova Mutum":{lat:-13.83,lng:-56.07}, "Campo Verde":{lat:-15.54,lng:-55.16},
  "Confresa":{lat:-10.64,lng:-51.57}, "Água Boa":{lat:-14.05,lng:-52.16},
  "Chapada dos Guimarães":{lat:-15.46,lng:-55.75}
};

const SEV_WEIGHT = { "pequeno":0.5, "medio":1, "grande":1.6, "muito-grande":2.2 };

const fireGradient = [
  "rgba(254, 240, 138, 0)",
  "rgba(254, 240, 138, 1)",
  "rgba(251, 191, 36, 1)",
  "rgba(249, 115, 22, 1)",
  "rgba(232, 98, 44, 1)",
  "rgba(220, 38, 38, 1)",
  "rgba(127, 29, 29, 1)"
];

let heatMap = null;
let heatMapLayer = null;
let markerCluster = [];
let currentMapView = "heat";

function initHeatMap(){
  if(!window.google || !google.maps) return;

  heatMap = new google.maps.Map(document.getElementById("heatmap"), {
    center: MT_CENTER,
    zoom: MT_ZOOM,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: true,
    clickableIcons: false,
    gestureHandling: "cooperative"
  });

  heatMapLayer = new window.AQHeatmapLayer({
    map: currentMapView === "heat" ? heatMap : null,
    radius: 34,
    opacity: 0.85,
    gradient: fireGradient
  });

  updateHeatMap();
}

function getPointsFromReports(rep){
  const points = [];
  rep.forEach(r => {
    let coords = null;
    if(r.endereco?.coordenadas?.latitude != null){
      coords = r.endereco.coordenadas;
    } else if(r.endereco?.municipio && MT_CITIES_COORDS[r.endereco.municipio]){
      const base = MT_CITIES_COORDS[r.endereco.municipio];
      /* Deslocamento estável (mesma denúncia = sempre o mesmo ponto),
         em vez de Math.random() puro, que fazia o marcador "pular"
         de lugar a cada atualização do mapa de calor. */
      const j = AQ.seededOffset(r.protocolo || r.id, 0.09);
      coords = {
        latitude: base.lat + j.dx,
        longitude: base.lng + j.dy
      };
    }
    if(coords){
      const w = SEV_WEIGHT[r.gravidade] || 1;
      points.push({
        r,
        latLng: new google.maps.LatLng(coords.latitude, coords.longitude),
        weight: w
      });
    }
  });
  return points;
}

function updateHeatMap(){
  if(!heatMap || !heatMapLayer) return;

  const rep = filtered();
  const points = getPointsFromReports(rep);

  markerCluster.forEach(m => m.setMap(null));
  markerCluster = [];

  heatMapLayer.setData(points.map(p => ({ location: p.latLng, weight: p.weight })));

  if(currentMapView === "markers"){
    points.forEach(p => {
      const st = STATUS_MAP[p.r.status] || STATUS_MAP.pendente;
      const marker = new google.maps.Marker({
        position: p.latLng,
        map: heatMap,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: st.color || "#e8622c",
          fillOpacity: 0.92,
          strokeColor: "#ffffff",
          strokeWeight: 2
        },
        title: `${p.r.protocolo} — ${st.label}`
      });
      marker.addListener("click", () => openDetails(p.r.protocolo));
      markerCluster.push(marker);
    });
  }

  if(points.length > 0){
    const bounds = new google.maps.LatLngBounds();
    points.forEach(p => bounds.extend(p.latLng));
    if(points.length === 1){ heatMap.setCenter(points[0].latLng); heatMap.setZoom(12); }
    else heatMap.fitBounds(bounds, { padding: 50 });
  } else {
    heatMap.setCenter(MT_CENTER);
    heatMap.setZoom(MT_ZOOM);
  }

  const n = points.length;
  document.getElementById("mapCount").innerHTML =
    `<i data-lucide="circle-dot"></i> ${n} denúncia${n !== 1 ? "s" : ""} plotada${n !== 1 ? "s" : ""}`;
  lucide.createIcons();
}

document.querySelectorAll(".map-view-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".map-view-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentMapView = btn.dataset.view;

    if(!heatMap || !heatMapLayer) return;
    if(currentMapView === "heat"){
      heatMapLayer.setMap(heatMap);
      markerCluster.forEach(m => m.setMap(null));
      markerCluster = [];
    } else {
      heatMapLayer.setMap(null);
    }
    updateHeatMap();
  });
});

document.getElementById("toggleMap").addEventListener("click", () => {
  document.getElementById("mapCard").classList.toggle("collapsed");
  setTimeout(() => { if(heatMap) google.maps.event.trigger(heatMap, "resize"); }, 260);
});

function waitForMaps(cb, tries = 0){
  if(window.google && google.maps && google.maps.OverlayView && window.AQHeatmapLayer){
    cb();
  } else if(tries < 60){
    setTimeout(() => waitForMaps(cb, tries + 1), 250);
  } else {
    document.getElementById("heatmap").innerHTML =
      `<div class="map-fallback">
         <div>
           <p style="font-weight:700">Não foi possível carregar o mapa</p>
           <p style="font-size:12px">Verifique sua chave do Google Maps API.</p>
         </div>
       </div>`;
  }
}
waitForMaps(() => initHeatMap());

/* ============== EVENTOS (filtros) ============== */
function refreshAll(){ renderTable(); updateHeatMap(); }

/* Busca com debounce: não refiltra a tabela a cada tecla */
const buscarComDebounce = AQ.debounce((valor)=>{ fSearch=valor; refreshAll(); }, 250);
document.getElementById("searchInput").addEventListener("input",(e)=>{
  buscarComDebounce(e.target.value);
});
document.getElementById("filterStatus").addEventListener("change",(e)=>{ fStatus=e.target.value; refreshAll(); });
document.getElementById("filterSeverity").addEventListener("change",(e)=>{ fSeverity=e.target.value; refreshAll(); });
document.getElementById("sortBy").addEventListener("change",(e)=>{ fSort=e.target.value; renderTable(); });
document.getElementById("refreshBtn").addEventListener("click",()=>{
  allReports=JSON.parse(localStorage.getItem("reports")||"[]");
  renderStats(); refreshAll(); showToast("Lista atualizada.");
});

/* ============== SEED DEMO (se vazio) ============== */
if(allReports.length===0){
  const now=Date.now();
  allReports=[
    {protocolo:"QMD-2026-000101",userEmail:null,anonima:true,status:"pendente",criadaEm:now-1000*60*30,
     tipo:"queimada",gravidade:"grande",situacao:"ativo",
     descricao:"Fumaça densa próxima à área de mata, aumentando com o vento.",
     riscoAVida:false,proximoDe:["vegetacao"],acesso:"moderado",equipeNoLocal:"nao",
     endereco:{tipoVia:"rodovia",nomeVia:"BR-163",numeroOuKm:"km 42",bairro:"Zona Rural",municipio:"Sinop",pontoReferencia:null,coordenadas:{latitude:-11.86,longitude:-55.50}}},
    {protocolo:"QMD-2026-000102",userEmail:null,anonima:true,status:"analise",criadaEm:now-1000*60*120,
     tipo:"fumaca",gravidade:"medio",situacao:"ativo",
     descricao:"Fumaça subindo de terreno baldio ao lado de residências.",
     riscoAVida:true,proximoDe:["casa"],acesso:"facil",equipeNoLocal:"nao",
     endereco:{tipoVia:"rua",nomeVia:"Rua das Palmeiras",numeroOuKm:"120",bairro:"Centro",municipio:"Cuiabá",pontoReferencia:null,coordenadas:null}},
    {protocolo:"QMD-2026-000103",userEmail:null,anonima:true,status:"em_andamento",criadaEm:now-1000*60*60*6,
     tipo:"queimada",gravidade:"muito-grande",situacao:"ativo",
     descricao:"Fogo de grande proporção em área de cerrado.",
     riscoAVida:true,proximoDe:["vegetacao","estrada"],acesso:"dificil",equipeNoLocal:"sim",
     endereco:{tipoVia:"estrada",nomeVia:"MT-251",numeroOuKm:"km 15",bairro:"Zona Rural",municipio:"Chapada dos Guimarães",pontoReferencia:null,coordenadas:null}},
    {protocolo:"QMD-2026-000104",userEmail:null,anonima:true,status:"concluida",criadaEm:now-1000*60*60*24,
     tipo:"fogo-controlado",gravidade:"pequeno",situacao:"extinto",
     descricao:"Fogueira controlada em propriedade rural, já extinta.",
     riscoAVida:false,proximoDe:["area-rural"],acesso:"facil",equipeNoLocal:"nao",
     endereco:{tipoVia:"zona-rural",nomeVia:"Fazenda São João",numeroOuKm:"s/n",bairro:"Zona Rural",municipio:"Rondonópolis",pontoReferencia:null,coordenadas:null}}
  ];
  saveReports();
}

/* ============== INIT ============== */
renderStats();
renderTable();
lucide.createIcons();