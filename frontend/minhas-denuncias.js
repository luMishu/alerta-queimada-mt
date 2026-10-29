(async function () {
try { await AQ.authReady; } catch (error) {
  const box = document.createElement("p"); box.setAttribute("role", "alert");
  box.textContent = AQ.auth.message(error); document.body.prepend(box); return;
}
    lucide.createIcons();

/* ====================== UTILS ====================== */
const toast = document.getElementById("toast");
function showToast(msg){
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

const htmlEl = document.documentElement;
/* ====================== MENU ====================== */
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
menuBtn.addEventListener("click", () => {
  const open = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
});

/* ====================== USER ====================== */
/* O avatar e o menu do usuário são montados por js/user-menu.js —
   esta página não mexe mais em #navUserSlot (evita chip duplicado). */
const currentUser = AQ.auth.current;

if(!currentUser){
  // Sem login → redireciona
  setTimeout(() => { window.location.href = "login.html"; }, 200);
}

/* ====================== STATUS MAP ====================== */
const STATUS_MAP = {
  pendente:     { label:"Pendente",      cls:"badge-pendente",   icon:"clock" },
  analise:      { label:"Em análise",    cls:"badge-analise",    icon:"search" },
  em_andamento: { label:"Em andamento",  cls:"badge-andamento",  icon:"loader-2" },
  concluida:    { label:"Concluída",     cls:"badge-concluida",  icon:"check-circle-2" },
  invalida:     { label:"Inválida",      cls:"badge-invalida",   icon:"x-circle" }
};

const SEV_MAP = {
  "pequeno":      { label:"Pequeno",      cls:"sev-pequeno" },
  "medio":        { label:"Médio",        cls:"sev-medio" },
  "grande":       { label:"Grande",       cls:"sev-grande" },
  "muito-grande": { label:"Muito grande", cls:"sev-muito-grande" }
};

const TYPE_LABEL = {
  "queimada":"Queimada",
  "fumaca":"Fumaça densa",
  "fogo-controlado":"Fogo controlado"
};

/* ====================== DATA ====================== */
async function loadReports(){ return AQ.reports.mine(); }

const FILTER_KEY = "minhas_filtro";
let currentFilter = localStorage.getItem(FILTER_KEY) || "all";
let reports = [];

/* ====================== RENDER ====================== */
function fmtDate(ts){
  if(ts === null || ts === undefined || ts === "") return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if(isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { day:"2-digit", month:"short", year:"numeric" }) +
         " • " + d.toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
}

function updateStats(){
  const total = reports.length;
  const pend = reports.filter(r => r.status === "pendente").length;
  const ana  = reports.filter(r => r.status === "analise").length;
  const and  = reports.filter(r => r.status === "em_andamento").length;
  const conc = reports.filter(r => r.status === "concluida").length;

  document.getElementById("statTotal").textContent    = total;
  document.getElementById("statPendente").textContent = pend;
  document.getElementById("statAnalise").textContent  = ana;
  document.getElementById("statConcluida").textContent= conc;

  document.getElementById("cAll").textContent  = total;
  document.getElementById("cPend").textContent = pend;
  document.getElementById("cAna").textContent  = ana;
  document.getElementById("cAnd").textContent  = and;
  document.getElementById("cConc").textContent = conc;
}

function renderList(){
  const list = document.getElementById("reportList");
  const empty = document.getElementById("emptyState");

  const filtered = currentFilter === "all"
    ? reports
    : reports.filter(r => r.status === currentFilter);

  if(filtered.length === 0){
    list.innerHTML = "";
    empty.style.display = "block";
    lucide.createIcons();
    return;
  }
  empty.style.display = "none";

  list.innerHTML = filtered.map(r => {
    const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
    const sev = SEV_MAP[r.gravidade] || {label:"Não informada",cls:"",weight:0};
    const tipo = TYPE_LABEL[r.tipo] || "Ocorrência";
    const endereco = r.endereco
      ? `${r.endereco.nomeVia || ""}, ${r.endereco.numeroOuKm || ""} — ${r.endereco.municipio || ""}`
      : "Local não informado";

    return `
      <article class="report-card" data-id="${AQ.esc(r.protocolo)}">
        <div class="report-icon"><i data-lucide="flame"></i></div>
        <div class="report-body">
          <div class="report-top">
            <span class="report-protocol">${AQ.esc(r.protocolo)}</span>
            <span class="report-date">${fmtDate(r.criadaEm)}</span>
          </div>
          <h3 class="report-title">${AQ.esc(tipo)} — ${AQ.esc(r.endereco?.municipio || "MT")}</h3>
          <p class="report-desc">${AQ.esc(r.descricao) || "Sem descrição"}</p>
          <div class="report-meta">
            <span><i data-lucide="map-pin"></i> ${AQ.esc(endereco)}</span>
            <span><i data-lucide="activity"></i> ${st.label}</span>
            <span class="severity"><span class="severity-dot ${sev.cls}"></span> ${sev.label}</span>
          </div>
        </div>
        <div class="report-actions">
          <span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i> ${st.label}</span>
          <button class="btn btn-outline btn-sm" data-action="details" data-id="${AQ.esc(r.protocolo)}">
            <i data-lucide="eye"></i> Detalhes
          </button>
        </div>
      </article>`;
  }).join("");

  list.querySelectorAll('[data-action="details"]').forEach(btn => {
    btn.addEventListener("click", () => openDetails(btn.dataset.id));
  });

  lucide.createIcons();
}

/* ====================== MODAL ====================== */
const modalOverlay = document.getElementById("modalOverlay");
const modalBody = document.getElementById("modalBody");
const modalProtocol = document.getElementById("modalProtocol");

function openDetails(protocol){
  const r = reports.find(x => x.protocolo === protocol);
  if(!r) return;
  const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
  const sev = SEV_MAP[r.gravidade] || {label:"Não informada",cls:"",weight:0};

  modalProtocol.textContent = r.protocolo || "—";

  const historico = r.historico || [
    { status:"pendente", data:r.criadaEm, nota:"Denúncia registrada no sistema." }
  ];

  modalBody.innerHTML = `
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i> ${st.label}</span></div></div>
      <div class="info-item"><div class="label">Gravidade</div><div class="value">${AQ.esc(sev.label)}</div></div>
      <div class="info-item"><div class="label">Tipo</div><div class="value">${AQ.esc(TYPE_LABEL[r.tipo] || "—")}</div></div>
      <div class="info-item"><div class="label">Registrada em</div><div class="value">${fmtDate(r.criadaEm)}</div></div>
      <div class="info-item" style="grid-column:1/-1"><div class="label">Local</div><div class="value">${r.endereco ? AQ.esc(`${r.endereco.tipoVia||""} ${r.endereco.nomeVia||""}, ${r.endereco.numeroOuKm||""} — ${r.endereco.bairro||""}, ${r.endereco.municipio||""}`) : "—"}</div></div>
      ${r.endereco?.pontoReferencia ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Referência</div><div class="value">${AQ.esc(r.endereco.pontoReferencia)}</div></div>` : ""}
      <div class="info-item" style="grid-column:1/-1"><div class="label">Descrição</div><div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao) || "—"}</div></div>
    </div>

    <h4 style="font-size:13px;font-weight:800;margin:20px 0 10px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">Histórico</h4>
    <div class="timeline">
      ${historico.map((h,i) => `
        <div class="tl-item">
          <div class="tl-dot ${i === historico.length-1 ? "done" : "pending"}"></div>
          <div class="tl-content">
            <p class="tl-status">${AQ.esc(STATUS_MAP[h.status]?.label || h.status)}</p>
            <p class="tl-date">${fmtDate(h.data)}</p>
            ${h.nota ? `<p class="tl-note">${AQ.esc(h.nota)}</p>` : ""}
          </div>
        </div>`).join("")}
    </div>
  `;
  modalOverlay.classList.add("open");
  AQ.reports.mountMedia(modalBody,r.arquivos,showToast);
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}

function closeModal(){
  modalOverlay.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("modalClose").addEventListener("click", closeModal);
document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => { if(e.target === modalOverlay) closeModal(); });
document.addEventListener("keydown", (e) => { if(e.key === "Escape") closeModal(); });

/* ====================== FILTROS ====================== */
document.querySelectorAll("#filterTabs .filter-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("#filterTabs .filter-tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentFilter = tab.dataset.filter;
    localStorage.setItem(FILTER_KEY, currentFilter);   // lembra a escolha
    renderList();
  });
});

/* Restaura a aba salva da última visita */
(function restaurarFiltro(){
  const tabs = document.querySelectorAll("#filterTabs .filter-tab");
  if(!tabs.length) return;
  const alvo = Array.from(tabs).find(t => t.dataset.filter === currentFilter);
  if(!alvo){ currentFilter = "all"; localStorage.removeItem(FILTER_KEY); return; }
  tabs.forEach(t => t.classList.remove("active"));
  alvo.classList.add("active");
})();

/* ====================== INIT ====================== */
const reloadBtn=document.createElement('button');reloadBtn.type='button';reloadBtn.className='btn btn-outline btn-sm';reloadBtn.textContent='Atualizar denúncias';
document.getElementById('reportList').before(reloadBtn);
let loading=false;
async function refreshReports(){
  if(loading||!currentUser)return;loading=true;reloadBtn.disabled=true;reloadBtn.textContent='Carregando denúncias...';
  try{reports=await loadReports();updateStats();renderList();reloadBtn.textContent='Atualizar denúncias';}
  catch(error){showToast(error.message);reloadBtn.textContent='Tentar carregar novamente';}
  finally{loading=false;reloadBtn.disabled=false;}
}
reloadBtn.onclick=refreshReports;
await refreshReports();
setInterval(()=>{if(!document.hidden)refreshReports();},60000);
lucide.createIcons();

})();
