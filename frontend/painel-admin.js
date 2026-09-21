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
const admin = JSON.parse(localStorage.getItem("admin") || "null");

if(!admin){
  setTimeout(() => { window.location.href = "login.html"; }, 200);
}

/* Fallback só para não quebrar a renderização no instante anterior
   ao redirecionamento acima. */
const adminAtual = admin || { id:"u4", nome:"Administrador",
  email:"admin@alertaqueimada.mt.gov.br", perfil:"admin" };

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

/* ============== DADOS ============== */
let reports = JSON.parse(localStorage.getItem("reports") || "[]");
let citizens = JSON.parse(localStorage.getItem("users") || "[]").map(c => ({
  ...c,
  id: c.id || "c_" + Math.random().toString(36).slice(2, 10),
  perfil: "cidadao",
  ativo: c.ativo !== false,
  criadoEm: c.criadoEm || c.createdAt || Date.now()
}));

// Usuários internos (persistidos)
let internalUsers = JSON.parse(localStorage.getItem("internal_users") || "null");
if(!internalUsers){
  internalUsers = [
    { id:"u1", nome:"Sgt. Oliveira", email:"oliveira@bombeiros.mt.gov.br", perfil:"bombeiro", ativo:true, criadoEm:Date.now()-1000*60*60*24*30 },
    { id:"u2", nome:"Cb. Souza",     email:"souza@bombeiros.mt.gov.br",    perfil:"bombeiro", ativo:true, criadoEm:Date.now()-1000*60*60*24*20 },
    { id:"u3", nome:"Ten. Martins",  email:"martins@bombeiros.mt.gov.br",  perfil:"bombeiro", ativo:true, criadoEm:Date.now()-1000*60*60*24*15 },
    { id:"u4", nome:"Administrador", email:"admin@alertaqueimada.mt.gov.br", perfil:"admin",  ativo:true, criadoEm:Date.now()-1000*60*60*24*60 }
  ];
  localStorage.setItem("internal_users", JSON.stringify(internalUsers));
}

let logs = JSON.parse(localStorage.getItem("audit_logs") || "[]");

/* ============== PERSISTÊNCIA ============== */
function saveInternalUsers(){ localStorage.setItem("internal_users", JSON.stringify(internalUsers)); }
function saveCitizens(){ localStorage.setItem("users", JSON.stringify(citizens)); }
function saveLogs(){ localStorage.setItem("audit_logs", JSON.stringify(logs)); }
function saveReports(){ localStorage.setItem("reports", JSON.stringify(reports)); }

const MAX_LOGS = 500;   // o localStorage não é infinito

function pushLog(acao, detalhe){
  logs.push({
    quando: Date.now(),
    usuario: adminAtual.email,
    acao,
    detalhe
  });
  /* Mantém só os 500 registros mais recentes */
  if(logs.length > MAX_LOGS){
    logs.splice(0, logs.length - MAX_LOGS);
  }
  saveLogs();
  renderLogs();
}

/* ============== SEEDS ============== */
if(reports.length === 0){
  const now = Date.now();
  reports = [
    {protocolo:"QMD-2026-A1B2C3",status:"pendente",criadaEm:now-1000*60*30,tipo:"queimada",gravidade:"grande",descricao:"Fumaça densa em área de mata.",endereco:{tipoVia:"rodovia",nomeVia:"BR-163",numeroOuKm:"km 42",bairro:"Zona Rural",municipio:"Sinop",pontoReferencia:null,coordenadas:{latitude:-11.86,longitude:-55.50}},riscoAVida:false,acesso:"moderado",historico:[{status:"pendente",data:now-1000*60*30,nota:"Denúncia registrada no sistema."}]},
    {protocolo:"QMD-2026-D4E5F6",status:"analise",criadaEm:now-1000*60*120,tipo:"fumaca",gravidade:"medio",descricao:"Fumaça em terreno baldio ao lado de casas.",endereco:{tipoVia:"rua",nomeVia:"Rua das Palmeiras",numeroOuKm:"120",bairro:"Centro",municipio:"Cuiabá",pontoReferencia:"Próximo à praça",coordenadas:null},riscoAVida:true,acesso:"facil",historico:[{status:"pendente",data:now-1000*60*120,nota:"Denúncia registrada."},{status:"analise",data:now-1000*60*60,nota:"Equipe verificando informações."}]},
    {protocolo:"QMD-2026-G7H8I9",status:"em_andamento",criadaEm:now-1000*60*60*6,tipo:"queimada",gravidade:"muito-grande",descricao:"Fogo em área de cerrado com propagação rápida.",endereco:{tipoVia:"estrada",nomeVia:"MT-251",numeroOuKm:"km 15",bairro:"Zona Rural",municipio:"Chapada dos Guimarães",pontoReferencia:null,coordenadas:null},riscoAVida:true,acesso:"dificil",historico:[{status:"pendente",data:now-1000*60*60*6,nota:"Denúncia registrada."},{status:"analise",data:now-1000*60*60*4,nota:"Confirmada gravidade."},{status:"em_andamento",data:now-1000*60*60*2,nota:"Equipe Bravo designada."}]},
    {protocolo:"QMD-2026-J1K2L3",status:"concluida",criadaEm:now-1000*60*60*24,tipo:"fogo-controlado",gravidade:"pequeno",descricao:"Fogueira controlada em propriedade rural.",endereco:{tipoVia:"zona-rural",nomeVia:"Fazenda São João",numeroOuKm:"s/n",bairro:"Zona Rural",municipio:"Rondonópolis",pontoReferencia:null,coordenadas:null},riscoAVida:false,acesso:"facil",historico:[{status:"pendente",data:now-1000*60*60*24,nota:"Denúncia registrada."},{status:"concluida",data:now-1000*60*60*20,nota:"Ocorrência encerrada sem risco."}]},
    {protocolo:"QMD-2026-M4N5O6",status:"concluida",criadaEm:now-1000*60*60*24*2,tipo:"queimada",gravidade:"medio",descricao:"Queimada em pasto próximo a estrada vicinal.",endereco:{tipoVia:"estrada",nomeVia:"Vicinal 12",numeroOuKm:"km 3",bairro:"Zona Rural",municipio:"Cuiabá",pontoReferencia:null,coordenadas:null},riscoAVida:false,acesso:"moderado",historico:[{status:"pendente",data:now-1000*60*60*24*2,nota:"Denúncia registrada."},{status:"concluida",data:now-1000*60*60*24,nota:"Fogo extinto pela equipe."}]},
    {protocolo:"QMD-2026-P7Q8R9",status:"pendente",criadaEm:now-1000*60*60*24*3,tipo:"fumaca",gravidade:"grande",descricao:"Coluna de fumaça visível de longe.",endereco:{tipoVia:"rodovia",nomeVia:"BR-163",numeroOuKm:"km 580",bairro:"Zona Rural",municipio:"Sinop",pontoReferencia:null,coordenadas:null},riscoAVida:false,acesso:"moderado",historico:[{status:"pendente",data:now-1000*60*60*24*3,nota:"Denúncia registrada."}]},
    {protocolo:"QMD-2026-S1T2U3",status:"invalida",criadaEm:now-1000*60*60*24*4,tipo:"queimada",gravidade:"pequeno",descricao:"Denúncia duplicada.",endereco:{tipoVia:"rua",nomeVia:"Rua X",numeroOuKm:"100",bairro:"Centro",municipio:"Várzea Grande",pontoReferencia:null,coordenadas:null},riscoAVida:false,acesso:"facil",historico:[{status:"pendente",data:now-1000*60*60*24*4,nota:"Denúncia registrada."},{status:"invalida",data:now-1000*60*60*24*4+1000*60*30,nota:"Duplicata da QMD-2026-M4N5O6."}]}
  ];
  saveReports();
}

if(logs.length === 0){
  const now = Date.now();
  logs = [
    { quando: now-1000*60*5,   usuario:"oliveira@bombeiros.mt.gov.br",       acao:"Atualizou status",        detalhe:"QMD-2026-G7H8I9 → Em andamento" },
    { quando: now-1000*60*45,  usuario:"souza@bombeiros.mt.gov.br",          acao:"Validou denúncia",        detalhe:"QMD-2026-D4E5F6" },
    { quando: now-1000*60*60*2,usuario:"admin@alertaqueimada.mt.gov.br",     acao:"Cadastrou usuário interno", detalhe:"martins@bombeiros.mt.gov.br" },
    { quando: now-1000*60*60*6,usuario:"oliveira@bombeiros.mt.gov.br",       acao:"Encerrou ocorrência",     detalhe:"QMD-2026-J1K2L3" },
    { quando: now-1000*60*60*24,usuario:"admin@alertaqueimada.mt.gov.br",    acao:"Exportou relatório",      detalhe:"Relatório mensal consolidado" }
  ];
  saveLogs();
}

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
      ${r.endereco?.coordenadas ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Coordenadas</div><div class="value" style="font-family:monospace">${r.endereco.coordenadas.latitude.toFixed(5)}, ${r.endereco.coordenadas.longitude.toFixed(5)}</div></div>` : ""}
      <div class="info-item" style="grid-column:1/-1">
        <div class="label">Descrição</div>
        <div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao) || "—"}</div>
      </div>
      <div class="info-item"><div class="label">Risco à vida</div><div class="value">${r.riscoAVida ? "Sim" : "Não"}</div></div>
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
  occModalOverlay.classList.add("open");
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
function updateUser(id, updates){
  const idxI = internalUsers.findIndex(u => u.id === id);
  if(idxI >= 0){
    internalUsers[idxI] = { ...internalUsers[idxI], ...updates };
    saveInternalUsers();
    return internalUsers[idxI];
  }
  const idxC = citizens.findIndex(u => u.id === id);
  if(idxC >= 0){
    citizens[idxC] = { ...citizens[idxC], ...updates };
    saveCitizens();
    return citizens[idxC];
  }
  return null;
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

document.getElementById("userModalSave").addEventListener("click", () => {
  if(!editingUserId) return;
  const nome = editUserName.value.trim();
  const email = editUserEmail.value.trim().toLowerCase();

  if(nome.length < 3){ showToast("Nome deve ter pelo menos 3 caracteres."); editUserName.focus(); return; }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ showToast("Informe um e-mail válido."); editUserEmail.focus(); return; }

  // Evita duplicidade de e-mail
  const dup = allUsers().find(u => u.email === email && u.id !== editingUserId);
  if(dup){ showToast("Já existe outro usuário com esse e-mail."); return; }

  const original = findUser(editingUserId);
  const isSelf = original?.email === adminAtual.email;

  const updates = {
    nome,
    email,
    perfil: isSelf ? original.perfil : editUserPerfil.value,
    ativo: isSelf ? original.ativo : (editUserStatus.value === "ativo")
  };

  const updated = updateUser(editingUserId, updates);
  if(updated){
    // Se editou a si mesmo, atualiza o admin logado
    if(isSelf){
      const newAdmin = { ...adminAtual, nome: updates.nome, email: updates.email };
      localStorage.setItem("admin", JSON.stringify(newAdmin));
      /* O header é do user-menu.js: pedimos a ele para se redesenhar
         em vez de mexer no DOM do chip (que não existe mais aqui). */
      const btnNome = document.querySelector(".aq-btn-name");
      if(btnNome) btnNome.textContent = (updates.nome || "Conta").split(" ")[0];
    }
    pushLog("Editou usuário", `${email} (${PERFIL_LABEL[updates.perfil]})`);
    showToast("Usuário atualizado com sucesso.");
  }
  closeUserModal();
  renderStats();
  renderUsers();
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
confirmOk.addEventListener("click", () => {
  if(typeof confirmAction === "function") confirmAction();
  closeConfirm();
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
      onOk: () => {
        updateUser(id, { ativo: false });
        pushLog("Desativou usuário", u.email);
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
      onOk: () => {
        updateUser(id, { ativo: true });
        pushLog("Reativou usuário", u.email);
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
      <td>${AQ.esc(l.usuario)}</td>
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

let heatMap = null, heatMapLayer = null, markerCluster = [], currentMapView = "heat";

function initHeatMapAdmin(){
  if(!window.google || !google.maps) return;
  heatMap = new google.maps.Map(document.getElementById("heatmap"), {
    center: MT_CENTER, zoom: MT_ZOOM,
    mapTypeControl:false, streetViewControl:false,
    fullscreenControl:true, clickableIcons:false,
    gestureHandling:"cooperative"
  });
  heatMapLayer = new google.maps.visualization.HeatmapLayer({
    map: heatMap, radius:34, opacity:0.85, gradient: fireGradient
  });
  updateHeatMapAdmin();
}

function getPointsFromReportsAdmin(rep){
  const pts = [];
  rep.forEach(r => {
    let coords = null;
    if(r.endereco?.coordenadas?.latitude != null) coords = r.endereco.coordenadas;
    else if(r.endereco?.municipio && MT_CITIES_COORDS[r.endereco.municipio]){
      const b = MT_CITIES_COORDS[r.endereco.municipio];
      const j = AQ.seededOffset(r.protocolo || r.id, 0.09);
      coords = {
        latitude: b.lat + j.dx,
        longitude: b.lng + j.dy
      };
    }
    if(coords){
      pts.push({
        r,
        latLng: new google.maps.LatLng(coords.latitude, coords.longitude),
        weight: SEV_WEIGHT[r.gravidade] || 1
      });
    }
  });
  return pts;
}

function updateHeatMapAdmin(){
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

  const n = pts.length;
  document.getElementById("mapCount").innerHTML =
    `<i data-lucide="circle-dot"></i> ${n} denúncia${n!==1?"s":""} plotada${n!==1?"s":""}`;
  lucide.createIcons();
}

document.querySelectorAll(".map-view-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".map-view-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentMapView = btn.dataset.view;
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
  if(window.google && google.maps && google.maps.visualization) cb();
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

document.getElementById("exportBtn").addEventListener("click", () => {
  const cols = ["Protocolo","Status","Município","Tipo","Gravidade","Data"];
  const rows = reports.map(r => [
    r.protocolo,
    r.status,
    r.endereco?.municipio || "",
    r.tipo || "",
    r.gravidade || "",
    r.criadaEm && !isNaN(new Date(r.criadaEm).getTime())
      ? new Date(r.criadaEm).toISOString()
      : ""
  ].map(csvCell));

  const csv = [cols.map(csvCell).join(";"), ...rows.map(r => r.join(";"))].join("\r\n");
  const blob = new Blob(["\ufeff" + csv], { type:"text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `denuncias_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  pushLog("Exportou relatório", `${reports.length} registros`);
  showToast("CSV exportado com sucesso.");
});


/* ============== ESC ============== */
document.addEventListener("keydown", (e) => {
  if(e.key === "Escape"){
    if(occModalOverlay.classList.contains("open")) closeOccModal();
    if(userModalOverlay.classList.contains("open")) closeUserModal();
    if(confirmOverlay.classList.contains("open")) closeConfirm();
  }
});

/* ============== INIT ============== */
renderStats();
renderOcc();
renderUsers();
renderLogs();
renderCharts();
window.addEventListener("resize", () => {
  if(statusChart) statusChart.resize();
  if(cityChart) cityChart.resize();
});