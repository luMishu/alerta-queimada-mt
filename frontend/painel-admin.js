(async function () {
try { await AQ.authReady; } catch (error) {
  const box = document.createElement("p"); box.setAttribute("role", "alert");
  box.textContent = AQ.auth.message(error); document.body.prepend(box); return;
}
lucide.createIcons();

/* ============== UTILS ============== */
const toast = document.getElementById("toast");
function showToast(m){
  toast.textContent = m;
  toast.classList.add("show");
  clearTimeout(window.tt);
  window.tt = setTimeout(() => toast.classList.remove("show"), 3000);
}

const htmlEl = document.documentElement;
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
menuBtn.addEventListener("click", () => {
  const o = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", o ? "true" : "false");
});

/* ============== SESSÃO DO ADMIN ============== */
/* O avatar/menu vem de js/user-menu.js — nada de #navUserSlot aqui. */
const admin = AQ.auth.current;
if(!admin || admin.perfil!=='admin') return;
const adminAtual=admin;

lucide.createIcons();

/* ============== MAPAS DE STATUS ============== */
const STATUS_MAP = {
  pendente:     { label:"Pendente",     cls:"badge-pendente",  icon:"clock",           color:"#f59e0b" },
  analise:      { label:"Em análise",   cls:"badge-analise",   icon:"search",          color:"#3b82f6" },
  em_andamento: { label:"Em andamento", cls:"badge-andamento", icon:"truck",           color:"#e8622c" },
  concluida:    { label:"Concluída",    cls:"badge-concluida", icon:"check-circle-2",  color:"#22c55e" },
  invalida:     { label:"Inválida",     cls:"badge-invalida",  icon:"x-circle",        color:"#dc2626" }
};
const TYPE_LABEL = { "queimada":"Queimada", "fumaca":"Fumaça densa", "fogo-controlado":"Fogo controlado" };
const SEV_LABEL = { "pequeno":"Pequeno", "medio":"Médio", "grande":"Grande", "muito-grande":"Muito grande" };
const PERFIL_LABEL = { admin:"Administrador", bombeiro:"Bombeiro", cidadao:"Cidadão" };
const PERFIL_CLS = { admin:"badge-admin", bombeiro:"badge-bombeiro", cidadao:"badge-cidadao" };

let reports=[],citizens=[],internalUsers=[],logs=[];

/* ============== FORMAT ============== */
function fmtDate(ts){
  if(ts===null||ts===undefined||ts==="") return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if(isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric" }) +
         " " + d.toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
}

/* ============== STATS ============== */
function renderStats(){
  const t = reports.length;
  const p = reports.filter(r => ["pendente","analise"].includes(r.status)).length;
  const d = reports.filter(r => r.status === "concluida").length;
  const u = (citizens.length || 0) + internalUsers.length;
  document.getElementById("kTotal").textContent = t;
  document.getElementById("kPending").textContent = p;
  document.getElementById("kDone").textContent = d;
  document.getElementById("kUsers").textContent = u;
}

/* ============== OCORRÊNCIAS ============== */
let occStatusFilter = "";

function renderOcc(){
  const body = document.getElementById("occBody");
  let arr = [...reports].sort((a,b) => b.criadaEm - a.criadaEm);
  if(occStatusFilter) arr = arr.filter(r => r.status === occStatusFilter);

  document.getElementById("occCount").textContent = `${arr.length} registro${arr.length !== 1 ? "s" : ""}`;

  if(arr.length === 0){
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhuma ocorrência encontrada com esse filtro.</td></tr>`;
    return;
  }

  body.innerHTML = arr.map(r => {
    const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
    return `
      <tr>
        <td><span class="td-protocol">${AQ.esc(r.protocolo)}</span></td>
        <td>${AQ.esc(r.endereco?.municipio) || "—"}</td>
        <td>${AQ.esc(TYPE_LABEL[r.tipo]) || "—"}</td>
        <td><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></td>
        <td><span class="td-sub">${fmtDate(r.criadaEm)}</span></td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-action="view-occ" data-id="${AQ.esc(r.protocolo)}" title="Ver detalhes">
              <i data-lucide="eye"></i>
            </button>
          </div>
        </td>
      </tr>`;
  }).join("");

  body.querySelectorAll('[data-action="view-occ"]').forEach(btn => {
    btn.addEventListener("click", () => openOccDetails(btn.dataset.id));
  });
  lucide.createIcons();
}

/* ============== MODAL OCORRÊNCIA ============== */
const occModalOverlay = document.getElementById("occModalOverlay");
const occModalBody    = document.getElementById("occModalBody");
const occModalProtocol= document.getElementById("occModalProtocol");

function openOccDetails(protocol){
  const r = reports.find(x => x.protocolo === protocol);
  if(!r){ showToast("Ocorrência não encontrada."); return; }

  const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
  const historico = r.historico || [{ status:"pendente", data:r.criadaEm, nota:"Denúncia registrada." }];

  occModalProtocol.textContent = r.protocolo;
  occModalBody.innerHTML = `
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></div></div>
      <div class="info-item"><div class="label">Gravidade</div><div class="value">${AQ.esc(SEV_LABEL[r.gravidade]) || "—"}</div></div>
      <div class="info-item"><div class="label">Tipo</div><div class="value">${AQ.esc(TYPE_LABEL[r.tipo]) || "—"}</div></div>
      <div class="info-item"><div class="label">Registrada em</div><div class="value">${fmtDate(r.criadaEm)}</div></div>
      <div class="info-item" style="grid-column:1/-1">
        <div class="label">Local</div>
        <div class="value">${r.endereco ? AQ.esc(`${r.endereco.tipoVia ? r.endereco.tipoVia+" " : ""}${r.endereco.nomeVia||""}, ${r.endereco.numeroOuKm||""} — ${r.endereco.bairro||""}, ${r.endereco.municipio||""}`) : "—"}</div>
      </div>
      ${r.endereco?.pontoReferencia ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Ponto de referência</div><div class="value">${AQ.esc(r.endereco.pontoReferencia)}</div></div>` : ""}
      ${r.endereco?.coordenadas ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Coordenadas</div><div class="value" style="font-family:monospace">${Number(r.endereco.coordenadas.latitude).toFixed(5)}, ${Number(r.endereco.coordenadas.longitude).toFixed(5)}</div></div>` : ""}
      <div class="info-item" style="grid-column:1/-1">
        <div class="label">Descrição</div>
        <div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao) || "—"}</div>
      </div>
      <div class="info-item"><div class="label">Risco à vida</div><div class="value">${r.riscoAVida === true ? "Sim" : r.riscoAVida === false ? "Não" : "Não sei"}</div></div>
      <div class="info-item"><div class="label">Acesso</div><div class="value">${AQ.esc(r.acesso) || "—"}</div></div>
      ${!r.anonima && r.userEmail ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Denunciante</div><div class="value">${AQ.esc(r.userEmail)}</div></div>` : `<div class="info-item" style="grid-column:1/-1"><div class="label">Denunciante</div><div class="value" style="color:var(--muted)">Anônima</div></div>`}
    </div>

    <h4 style="font-size:13px;font-weight:800;margin:22px 0 10px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">Histórico</h4>
    <div class="timeline">
      ${historico.map(h => `
        <div class="tl-item">
          <div class="tl-dot"></div>
          <div class="tl-content">
            <p class="tl-status">${AQ.esc(STATUS_MAP[h.status]?.label || h.status)}</p>
            <p class="tl-date">${fmtDate(h.data)}</p>
            ${h.nota ? `<p class="tl-note">${AQ.esc(h.nota)}</p>` : ""}
          </div>
        </div>`).join("")}
    </div>
  `;
  AQ.operations.mountMedia(occModalBody,r,showToast);
  AQ.operations.mountEmails(occModalBody,r);
  AQ.operations.mountStatus(occModalBody,r,async()=>{await reloadAdmin();closeOccModal();},showToast);
  occModalOverlay.classList.add("open" );
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}

function closeOccModal(){
  occModalOverlay.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("occModalClose").addEventListener("click", closeOccModal);
document.getElementById("occModalCloseBtn").addEventListener("click", closeOccModal);
occModalOverlay.addEventListener("click", (e) => { if(e.target === occModalOverlay) closeOccModal(); });

document.getElementById("occStatusFilter").addEventListener("change", (e) => {
  occStatusFilter = e.target.value;
  renderOcc();
});

/* ============== USUÁRIOS ============== */
let userPerfilFilter = "";
let userStatusFilter = "";

function allUsers(){
  return [
    ...internalUsers.map(u => ({ ...u, _scope:"internal" })),
    ...citizens.map(u => ({ ...u, _scope:"citizen" }))
  ];
}

function renderUsers(){
  const body = document.getElementById("userBody");
  let arr = allUsers().sort((a,b) => b.criadoEm - a.criadoEm);

  if(userPerfilFilter) arr = arr.filter(u => u.perfil === userPerfilFilter);
  if(userStatusFilter) arr = arr.filter(u => (userStatusFilter === "ativo" ? u.ativo : !u.ativo));

  const total = allUsers().length;
  const ativos = allUsers().filter(u => u.ativo).length;
  document.getElementById("userCount").textContent = `${total} usuário${total!==1?"s":""} · ${ativos} ativo${ativos!==1?"s":""}`;

  if(arr.length === 0){
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhum usuário encontrado com esse filtro.</td></tr>`;
    return;
  }

  body.innerHTML = arr.map(u => {
    const cls = PERFIL_CLS[u.perfil] || "badge-cidadao";
    const label = PERFIL_LABEL[u.perfil] || "Cidadão";
    const isSelf = u.email === adminAtual.email;
    return `
      <tr class="${u.ativo ? "" : "inactive"}" data-id="${AQ.esc(u.id)}">
        <td><span class="td-title">${AQ.esc(u.nome) || "—"}</span>${isSelf ? '<span class="td-sub">(você)</span>' : ''}</td>
        <td>${AQ.esc(u.email) || "—"}</td>
        <td><span class="badge ${cls}">${AQ.esc(label)}</span></td>
        <td>
          <span class="badge ${u.ativo ? 'badge-ativo' : 'badge-inativo'}">
            <i data-lucide="${u.ativo ? 'check-circle-2' : 'ban'}"></i>${u.ativo ? "Ativo" : "Inativo"}
          </span>
        </td>
        <td><span class="td-sub">${fmtDate(u.criadoEm)}</span></td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-action="edit-user" data-id="${AQ.esc(u.id)}" title="Editar">
              <i data-lucide="pencil"></i>
            </button>
            <button class="icon-btn ${u.ativo ? 'danger' : 'success'}"
                    data-action="toggle-user"
                    data-id="${AQ.esc(u.id)}"
                    ${isSelf ? 'disabled title="Você não pode desativar sua própria conta"' : `title="${u.ativo ? 'Desativar' : 'Reativar'}"`}>
              <i data-lucide="${u.ativo ? 'user-x' : 'user-check'}"></i>
            </button>
          </div>
        </td>
      </tr>`;
  }).join("");

  body.querySelectorAll('[data-action="edit-user"]').forEach(btn => {
    btn.addEventListener("click", () => openUserEdit(btn.dataset.id));
  });
  body.querySelectorAll('[data-action="toggle-user"]').forEach(btn => {
    if(btn.disabled) return;
    btn.addEventListener("click", () => confirmToggleUser(btn.dataset.id));
  });
  lucide.createIcons();
}

document.getElementById("userPerfilFilter").addEventListener("change", (e) => {
  userPerfilFilter = e.target.value;
  renderUsers();
});
document.getElementById("userStatusFilter").addEventListener("change", (e) => {
  userStatusFilter = e.target.value;
  renderUsers();
});

/* ============== HELPERS DE BUSCA ============== */
function findUser(id){
  return allUsers().find(u => u.id === id);
}
async function updateUser(id,updates){
  const current=findUser(id);if(!current)throw Error('Usuário não encontrado.');
  await AQ.operations.updateUser(id,{...current,...updates});
  await reloadAdmin();
}

/* ============== MODAL EDITAR USUÁRIO ============== */
const userModalOverlay = document.getElementById("userModalOverlay");
const userModalSub     = document.getElementById("userModalSub");
const editUserName     = document.getElementById("editUserName");
const editUserEmail    = document.getElementById("editUserEmail");
const editUserPerfil   = document.getElementById("editUserPerfil");
const editUserStatus   = document.getElementById("editUserStatus");
let editingUserId = null;

function openUserEdit(id){
  const u = findUser(id);
  if(!u){ showToast("Usuário não encontrado."); return; }

  editingUserId = id;
  userModalSub.textContent = `ID: ${id}`;
  editUserName.value = u.nome || "";
  editUserEmail.value = u.email || "";
  editUserPerfil.value = u.perfil || "cidadao";
  editUserStatus.value = u.ativo ? "ativo" : "inativo";

  // Proteção: admin não pode remover o próprio perfil admin
  const isSelf = u.email === adminAtual.email;
  editUserPerfil.disabled = isSelf;
  editUserStatus.disabled = isSelf;
  editUserPerfil.style.opacity = isSelf ? ".6" : "1";
  editUserStatus.style.opacity = isSelf ? ".6" : "1";

  userModalOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
  setTimeout(() => editUserName.focus(), 100);
}

function closeUserModal(){
  userModalOverlay.classList.remove("open");
  document.body.style.overflow = "";
  editingUserId = null;
}

document.getElementById("userModalClose").addEventListener("click", closeUserModal);
document.getElementById("userModalCancel").addEventListener("click", closeUserModal);
userModalOverlay.addEventListener("click", (e) => { if(e.target === userModalOverlay) closeUserModal(); });

document.getElementById('userModalSave').addEventListener('click',async()=>{
  if(!editingUserId)return;const button=document.getElementById('userModalSave');if(button.disabled)return;
  const original=findUser(editingUserId),nome=editUserName.value.trim();
  if(nome.length<3){showToast('Nome deve ter pelo menos 3 caracteres.');return;}
  button.disabled=true;
  try{await updateUser(editingUserId,{nome,perfil:original.id===adminAtual.id?original.perfil:editUserPerfil.value,ativo:original.id===adminAtual.id?original.ativo:editUserStatus.value==='ativo'});closeUserModal();showToast('Usuário atualizado no banco. Alterações de acesso exigem novo login.');}
  catch(error){showToast(error.message);}
  finally{button.disabled=false;}
});

/* ============== CONFIRM DIALOG ============== */
const confirmOverlay = document.getElementById("confirmOverlay");
const confirmIcon    = document.getElementById("confirmIcon");
const confirmTitle   = document.getElementById("confirmTitle");
const confirmMsg     = document.getElementById("confirmMsg");
const confirmOk      = document.getElementById("confirmOk");
const confirmCancel  = document.getElementById("confirmCancel");
let confirmAction = null;

function openConfirm({ icon = "alert-triangle", variant = "warning", title, message, okLabel = "Confirmar", onOk }){
  confirmIcon.className = "confirm-icon" + (variant === "danger" ? " danger" : variant === "success" ? " success" : "");
  confirmIcon.innerHTML = `<i data-lucide="${icon}"></i>`;
  confirmTitle.textContent = title;
  confirmMsg.textContent = message;
  confirmOk.className = "btn " + (variant === "success" ? "btn-success" : "btn-danger");
  confirmOk.textContent = okLabel;
  confirmAction = onOk;
  confirmOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}

function closeConfirm(){
  confirmOverlay.classList.remove("open");
  document.body.style.overflow = "";
  confirmAction = null;
}
confirmCancel.addEventListener("click", closeConfirm);
confirmOverlay.addEventListener("click", (e) => { if(e.target === confirmOverlay) closeConfirm(); });
confirmOk.addEventListener("click", async () => {
  if(confirmOk.disabled)return;confirmOk.disabled=true;
  try{if(typeof confirmAction === 'function')await confirmAction();closeConfirm();}
  catch(error){showToast(error.message);}
  finally{confirmOk.disabled=false;}
});

/* ============== TOGGLE USER ATIVO/INATIVO ============== */
function confirmToggleUser(id){
  const u = findUser(id);
  if(!u) return;
  if(u.email === adminAtual.email){
    showToast("Você não pode desativar sua própria conta.");
    return;
  }

  if(u.ativo){
    openConfirm({
      icon: "user-x",
      variant: "danger",
      title: "Desativar usuário?",
      message: `"${u.nome}" perderá acesso ao sistema até ser reativado. Você pode reverter isso a qualquer momento.`,
      okLabel: "Desativar",
      onOk: async () => {
        await updateUser(id, { ativo: false });

        showToast("Usuário desativado.");
        renderStats();
        renderUsers();
      }
    });
  } else {
    openConfirm({
      icon: "user-check",
      variant: "success",
      title: "Reativar usuário?",
      message: `"${u.nome}" voltará a ter acesso ao sistema com as mesmas permissões.`,
      okLabel: "Reativar",
      onOk: async () => {
        await updateUser(id, { ativo: true });

        showToast("Usuário reativado.");
        renderStats();
        renderUsers();
      }
    });
  }
}

/* ============== LOGS ============== */
function renderLogs(){
  const body = document.getElementById("logBody");
  const arr = [...logs].sort((a,b) => b.quando - a.quando).slice(0, 15);

  if(arr.length === 0){
    body.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhuma ação registrada ainda.</td></tr>`;
    return;
  }

  body.innerHTML = arr.map(l => `
    <tr>
      <td><span class="td-sub">${fmtDate(l.quando)}</span></td>
      <td>${AQ.esc(findUser(l.usuario)?.email || l.usuario)}</td>
      <td><span class="td-title">${AQ.esc(l.acao)}</span></td>
      <td><span class="td-sub">${AQ.esc(l.detalhe) || "—"}</span></td>
    </tr>`).join("");
}

/* ============== CHARTS ============== */
let statusChart, cityChart;
function chartColors(){
  const cs = getComputedStyle(document.documentElement);
  return {
    text: cs.getPropertyValue("--text").trim() || "#231c14",
    muted: cs.getPropertyValue("--muted").trim() || "#847a6c",
    border: cs.getPropertyValue("--border").trim() || "#eae2d3",
    cardBg: cs.getPropertyValue("--card-bg").trim() || "#fff"
  };
}

function renderCharts(){
  if(!window.Chart)return;
  const c = chartColors();

  const counts = {};
  reports.forEach(r => counts[r.status] = (counts[r.status] || 0) + 1);
  const statusLabels = Object.keys(counts).map(k => STATUS_MAP[k]?.label || k);
  const statusData = Object.values(counts);
  const statusColors = Object.keys(counts).map(k => STATUS_MAP[k]?.color || "#999");

  if(statusChart) statusChart.destroy();
  statusChart = new Chart(document.getElementById("statusChart"), {
    type: "doughnut",
    data: {
      labels: statusLabels,
      datasets: [{ data: statusData, backgroundColor: statusColors, borderWidth: 0, spacing: 3 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: "62%",
      plugins: {
        legend: { position: "bottom", labels: { color: c.text, padding: 14, font: { size: 12, weight: "600" }, usePointStyle: true, pointStyle: "circle" } },
        tooltip: { backgroundColor: c.cardBg, titleColor: c.text, bodyColor: c.muted, borderColor: c.border, borderWidth: 1, padding: 10 }
      }
    }
  });

  const byCity = {};
  reports.forEach(r => {
    const m = r.endereco?.municipio || "Não informado";
    byCity[m] = (byCity[m] || 0) + 1;
  });
  const sorted = Object.entries(byCity).sort((a,b) => b[1] - a[1]).slice(0, 6);

  if(cityChart) cityChart.destroy();
  cityChart = new Chart(document.getElementById("cityChart"), {
    type: "bar",
    data: {
      labels: sorted.map(x => x[0]),
      datasets: [{
        label: "Denúncias",
        data: sorted.map(x => x[1]),
        backgroundColor: "#e8622c",
        borderRadius: 6,
        barThickness: 26
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: c.cardBg, titleColor: c.text, bodyColor: c.muted, borderColor: c.border, borderWidth: 1, padding: 10 }
      },
      scales: {
        x: { ticks: { color: c.muted, font: { size: 11, weight: "600" } }, grid: { display: false } },
        y: { ticks: { color: c.muted, font: { size: 11 }, precision: 0 }, grid: { color: c.border }, beginAtZero: true }
      }
    }
  });
}
function updateChartColors(){ if(statusChart || cityChart) renderCharts(); }

/* ============== MAPA DE CALOR ============== */
const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM = 6;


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

let heatMap = null, heatMapLayer = null, markerCluster = [], currentMapView = "heat";

function initHeatMapAdmin(){
  if(!window.google || !google.maps) return;
  heatMap = new google.maps.Map(document.getElementById("heatmap"), {
    center: MT_CENTER, zoom: MT_ZOOM,
    mapTypeControl:false, streetViewControl:false,
    fullscreenControl:true, clickableIcons:false,
    gestureHandling:"cooperative"
  });
  heatMapLayer = new window.AQHeatmapLayer({
    map: currentMapView === "heat" ? heatMap : null, radius:34, opacity:0.85, gradient: fireGradient
  });
  updateHeatMapAdmin();
}

function getPointsFromReportsAdmin(rep){
  return AQ.operations.mapPoints(rep).map(p=>({r:p.r,
    latLng:new google.maps.LatLng(p.latitude,p.longitude),weight:SEV_WEIGHT[p.r.gravidade]||1}));
}

function updateHeatMapAdmin(){
  document.getElementById("mapCount").textContent=AQ.operations.mapSummary(reports.length,AQ.operations.mapPoints(reports).length);
  if(!heatMap || !heatMapLayer) return;
  const pts = getPointsFromReportsAdmin(reports);

  markerCluster.forEach(m => m.setMap(null));
  markerCluster = [];

  heatMapLayer.setData(pts.map(p => ({ location:p.latLng, weight:p.weight })));

  if(currentMapView === "markers"){
    pts.forEach(p => {
      const st = STATUS_MAP[p.r.status] || STATUS_MAP.pendente;
      const m = new google.maps.Marker({
        position:p.latLng, map:heatMap,
        icon:{
          path: google.maps.SymbolPath.CIRCLE, scale:7,
          fillColor: st.color || "#e8622c", fillOpacity:.92,
          strokeColor:"#fff", strokeWeight:2
        },
        title:`${p.r.protocolo} — ${st.label}`
      });
      m.addListener("click", () => openOccDetails(p.r.protocolo));
      markerCluster.push(m);
    });
  }

  if(pts.length > 0){
    const b = new google.maps.LatLngBounds();
    pts.forEach(p => b.extend(p.latLng));
    if(pts.length === 1){ heatMap.setCenter(pts[0].latLng); heatMap.setZoom(12); }
    else heatMap.fitBounds(b, { padding:50 });
  } else {
    heatMap.setCenter(MT_CENTER); heatMap.setZoom(MT_ZOOM);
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
    updateHeatMapAdmin();
  });
});

function waitForMapsAdmin(cb, tries = 0){
  if(window.google && google.maps && google.maps.OverlayView && window.AQHeatmapLayer) cb();
  else if(tries < 60) setTimeout(() => waitForMapsAdmin(cb, tries + 1), 250);
  else document.getElementById("heatmap").innerHTML =
    `<div class="map-fallback"><div>
      <p style="font-weight:700">Não foi possível carregar o mapa</p>
      <p style="font-size:12px">Verifique sua chave do Google Maps API.</p>
    </div></div>`;
}
waitForMapsAdmin(() => initHeatMapAdmin());

/* ============== EXPORT CSV ============== */
/* Escapa uma célula de CSV: aspas duplicadas, campo entre aspas e
   prefixo ' em valores que começam com = + - @ (evita fórmula sendo
   executada ao abrir no Excel). */
function csvCell(valor){
  let v = (valor === null || valor === undefined) ? "" : String(valor);
  if(/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}

/* A exportação é configurada na janela compartilhada de relatorios.js. */

/* ============== ESC ============== */
document.addEventListener("keydown", (e) => {
  if(e.key === "Escape"){
    if(occModalOverlay.classList.contains("open")) closeOccModal();
    if(userModalOverlay.classList.contains("open")) closeUserModal();
    if(confirmOverlay.classList.contains("open")) closeConfirm();
  }
});

/* ============== INIT ============== */
const refreshButton=document.createElement('button');refreshButton.className='btn btn-outline';refreshButton.type='button';refreshButton.textContent='Atualizar painel';
document.getElementById('exportBtn').before(refreshButton);
let loadingAdmin=false;
async function reloadAdmin(){
  if(loadingAdmin)return;loadingAdmin=true;refreshButton.disabled=true;
  try{const [rows,users,audit]=await Promise.all([AQ.operations.list(),AQ.operations.users(),AQ.operations.logs()]);reports=rows;citizens=users.filter(u=>u.perfil==='cidadao');internalUsers=users.filter(u=>u.perfil!=='cidadao');logs=audit;renderStats();renderOcc();renderUsers();renderLogs();renderCharts();updateHeatMapAdmin();}
  catch(error){showToast(error.message);}
  finally{loadingAdmin=false;refreshButton.disabled=false;}
}
refreshButton.onclick=reloadAdmin;
const tabs = [...document.querySelectorAll('[data-admin-tab]')];
function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }
  if (selected.dataset.adminTab === 'operacao') updateHeatMapAdmin();
}
for (const [index, tab] of tabs.entries()) {
  tab.onclick = () => selectTab(tab);
  tab.onkeydown = event => {
    const keys = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    selectTab(next);
    next.focus();
  };
}
function revealSection() {
  const section = { '#ocorrencias': 'operacao', '#usuarios': 'usuarios', '#logs': 'auditoria' }[location.hash];
  const tab = tabs.find(item => item.dataset.adminTab === section);
  if (tab) selectTab(tab);
}
document.querySelectorAll('#mainNav a[href^="#"]').forEach(link => {
  link.addEventListener('click', () => {
    const target = document.getElementById(link.hash.slice(1));
    const tab = tabs.find(item => item.getAttribute('aria-controls') === target?.closest('[role="tabpanel"]')?.id);
    if (tab) selectTab(tab);
  });
});
window.addEventListener('hashchange', revealSection);
revealSection();
await reloadAdmin();
setInterval(()=>{if(!document.hidden)reloadAdmin();},60000);
window.addEventListener("resize", () => {
  if(statusChart) statusChart.resize();
  if(cityChart) cityChart.resize();
});
})();
