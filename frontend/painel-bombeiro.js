(async function () {
try { await AQ.authReady; } catch (error) {
  const box = document.createElement("p"); box.setAttribute("role", "alert");
  box.textContent = AQ.auth.message(error); document.body.prepend(box); return;
}
lucide.createIcons();

/* ============== UTILS ============== */
const toast = document.getElementById("toast");
function showToast(m){ toast.textContent=m; toast.classList.add("show");
  clearTimeout(window.tt); window.tt=setTimeout(()=>toast.classList.remove("show"),3000); }

const htmlEl = document.documentElement;
/* ============== SESSÃO DO OPERADOR ============== */
/* O avatar/menu vem de js/user-menu.js — esta página não escreve
   mais em #navUserSlot. Aqui só resolvemos quem está logado e o
   que essa pessoa pode fazer. */
const operador = AQ.auth.current;
if(!operador || !['bombeiro','admin'].includes(operador.perfil)) return;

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
let allReports = [];



function fmtDate(ts){
  if(ts===null||ts===undefined||ts==="") return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if(isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric"})+
         " "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}

/* ============== FILTROS ============== */
let fStatus="", fSeverity="", fSearch="", fSort="recent";
const dateFrom = document.getElementById('opsFrom');
const dateTo = document.getElementById('opsTo');
const dateError = document.getElementById('opsDateError');

function filtered(){
  const start = dateFrom.value;
  const end = dateTo.value;
  const invalid = start && end && start > end;
  dateError.textContent = invalid ? 'A data inicial deve ser anterior ou igual à data final.' : '';
  if (invalid) return [];
  let arr = AQReportData.filter(allReports, { start, end });
  if(fStatus) arr=arr.filter(r=>r.status===fStatus);
  if(fSeverity) arr=arr.filter(r=>r.gravidade===fSeverity);
  if(fSearch){
    const q=fSearch.toLowerCase();
    arr=arr.filter(r=>
      AQ.operations.codigoCurto(r).toLowerCase().includes(q) ||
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

let gruposDeRelatos = new Map();
async function carregarAgrupamentos() {
  const aviso = document.getElementById("estadoAgrupamento");
  try {
    gruposDeRelatos = await AQ.operations.agrupamentos();
    aviso.textContent = "";
  } catch {
    gruposDeRelatos = new Map();
    aviso.textContent = "Agrupamento indisponível. Os relatos estão sendo exibidos separadamente.";
  }
}
async function atualizarAgrupamentoDaLista() {
  await carregarAgrupamentos();
  renderTable();
}

const opsViewFilter = document.getElementById("opsViewFilter");

function renderTable(){
  const body=document.getElementById("tableBody");
  const wrap=document.getElementById("tableWrap");
  const empty=document.getElementById("emptyState");
  const relatos = filtered();
  const todosOsRelatos = opsViewFilter.value === "todos";
  const rows = todosOsRelatos ? relatos : AQ.operations.agruparRelatos(relatos,gruposDeRelatos,allReports);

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
    const principal = gruposDeRelatos.get(r.id);
    const vinculo = todosOsRelatos && principal
      ? (principal === r.id ? "Relato principal" : "Relato vinculado")
      : r.totalGrupo > 1 ? `${r.totalGrupo} relatos no grupo` : "";
    return `
      <tr data-id="${AQ.esc(r.id)}">
        <td>
          <span class="td-title">${AQ.esc(tipo)}</span>
          <span class="td-sub">${AQ.esc(AQ.operations.codigoCurto(r))}</span>
          ${vinculo ? `<span class="td-sub">${vinculo}</span>` : ""}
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
            <button class="icon-btn" data-action="open" data-id="${AQ.esc(r.id)}" title="Ver detalhes">
              <i data-lucide="eye"></i>
            </button>
          </div>
        </td>
      </tr>`;
  }).join("");

  AQ.operations.rotularTabela(body);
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
  const r=allReports.find(x=>x.id===protocol || x.protocolo===protocol);
  if(!r) return;
  currentProtocol=protocol;
  const st=STATUS_MAP[r.status]||STATUS_MAP.pendente;
  const sv=SEV_MAP[r.gravidade]||{label:"Não informada",cls:"",weight:0};
  const historico=r.historico||[{status:"pendente",data:r.criadaEm,nota:"Denúncia registrada."}];

  modalProtocol.textContent="Referência " + AQ.operations.codigoCurto(r);
  modalBody.innerHTML=`
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></div></div>
      <div class="info-item"><div class="label">Tamanho do fogo</div><div class="value">${AQ.esc(sv.label)}</div></div>
      <div class="info-item"><div class="label">Tipo</div><div class="value">${AQ.esc(TYPE_LABEL[r.tipo]||"—")}</div></div>
      <div class="info-item"><div class="label">Registrada</div><div class="value">${fmtDate(r.criadaEm)}</div></div>
      ${r.envioAnonimo ? `<div class="info-item"><div class="label">${r.contaVinculadaNome ? "Conta vinculada" : "Forma de envio"}</div><div class="value">${r.contaVinculadaNome ? AQ.esc(r.contaVinculadaNome) : "Anônima"}</div></div>` : ""}
      <div class="info-item" style="grid-column:1/-1"><div class="label">Local</div><div class="value">${r.endereco?AQ.esc(`${r.endereco.tipoVia||""} ${r.endereco.nomeVia||""}, ${r.endereco.numeroOuKm||""} — ${r.endereco.bairro||""}, ${r.endereco.municipio||""}`):"—"}</div></div>
      ${r.endereco?.pontoReferencia?`<div class="info-item" style="grid-column:1/-1"><div class="label">Ponto de referência</div><div class="value">${AQ.esc(r.endereco.pontoReferencia)}</div></div>`:""}
      ${r.endereco?.coordenadas?`<div class="info-item" style="grid-column:1/-1"><div class="label">Coordenadas</div><div class="value" style="font-family:monospace">${Number(r.endereco.coordenadas.latitude).toFixed(5)}, ${Number(r.endereco.coordenadas.longitude).toFixed(5)}</div></div>`:""}
      <div class="info-item" style="grid-column:1/-1"><div class="label">Descrição</div><div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao)||"—"}</div></div>
      <div class="info-item"><div class="label">Risco à vida</div><div class="value">${r.riscoAVida===true?"Sim":r.riscoAVida===false?"Não":"Não sei"}</div></div>
      <div class="info-item"><div class="label">Acesso</div><div class="value">${AQ.esc(r.acesso)||"—"}</div></div>
      ${AQ.operations.detailsHtml(r)}
    </div>

    <div class="triagem-detalhe">
      <div data-triagem-atualizacao></div>
      <div class="triagem-detalhe-contexto" data-triagem-contexto></div>
    </div>
    <h4 class="triagem-historico-titulo">Histórico</h4>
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

  const contextoTriagem = modalBody.querySelector('[data-triagem-contexto]');
  const atualizacaoTriagem = modalBody.querySelector('[data-triagem-atualizacao]');
  AQ.operations.mountGrupo(contextoTriagem,r,openDetails,gruposDeRelatos,allReports);
  AQ.operations.mountIndicios(contextoTriagem,r);
  const blocoRelacoes = AQ.operations.mountRelacoes(contextoTriagem,r,openDetails,async () => {
    await atualizarAgrupamentoDaLista();
    if (modalBody.contains(blocoRelacoes)) AQ.operations.mountGrupo(contextoTriagem,r,openDetails,gruposDeRelatos,allReports);
  });
  AQ.operations.mountMedia(modalBody,r,showToast);
  AQ.operations.mountStatus(atualizacaoTriagem,r,async()=>{await reloadReports();closeModal();},showToast,gruposDeRelatos,allReports);
}

function closeModal(){ modalOverlay.classList.remove("open"); document.body.style.overflow=""; }
document.getElementById("modalClose").addEventListener("click",closeModal);
document.getElementById("modalCloseBtn").addEventListener("click",closeModal);
modalOverlay.addEventListener("click",(e)=>{ if(e.target===modalOverlay) closeModal(); });
document.addEventListener("keydown",(e)=>{ if(e.key==="Escape") closeModal(); });

/* ============== MAPA DE CALOR ============== */
const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM = 6;


const SEV_WEIGHT = { "pequeno":0.5, "medio":1, "grande":1.6, "muito-grande":2.2 };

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
    opacity: 0.85
  });
  window.AQHeatmapLayer.bindTheme(heatMap, heatMapLayer);

  updateHeatMap();
}

function getPointsFromReports(rep){
  return AQ.operations.mapPoints(rep).map(p=>({r:p.r,
    latLng:new google.maps.LatLng(p.latitude,p.longitude),weight:SEV_WEIGHT[p.r.gravidade]||1}));
}

function updateHeatMap(){
  const rep = filtered();
  document.getElementById("mapCount").textContent=AQ.operations.mapSummary(rep.length,AQ.operations.mapPoints(rep).length);
  if(!heatMap || !heatMapLayer) return;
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
        title: `${AQ.operations.codigoCurto(p.r)} — ${st.label}`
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
opsViewFilter.addEventListener("change", renderTable);
document.getElementById("filterStatus").addEventListener("change",(e)=>{ fStatus=e.target.value; refreshAll(); });
document.getElementById("filterSeverity").addEventListener("change",(e)=>{ fSeverity=e.target.value; refreshAll(); });
document.getElementById("sortBy").addEventListener("change",(e)=>{ fSort=e.target.value; renderTable(); });
dateFrom.addEventListener('change', refreshAll);
dateTo.addEventListener('change', refreshAll);
document.getElementById('refreshBtn').addEventListener('click',()=>reloadReports(true));
let loadingReports=false;
async function reloadReports(manual = false){
  if(loadingReports)return;loadingReports=true;const button=document.getElementById('refreshBtn');button.disabled=true;
  if (manual) AQ.feedbackAtualizacao(button, 'carregando');
  try {
    const [registros] = await Promise.all([AQ.operations.list(), carregarAgrupamentos()]);
    allReports=registros;renderStats();refreshAll();
    if (manual) AQ.feedbackAtualizacao(button, 'pronto');
  } catch(error) {
    if (manual) AQ.feedbackAtualizacao(button, 'falha');
    showToast(error.message);
  }
  finally{loadingReports=false;button.disabled=false;}
}

/* ============== INIT ============== */
await reloadReports();
setInterval(()=>{if(!document.hidden)reloadReports();},60000);
lucide.createIcons();
})();
