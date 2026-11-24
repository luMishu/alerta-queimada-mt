/* PAINEL ADMIN */
lucide.createIcons();

/* ============== UTILS ============== */
const toast = document.getElementById("toast");
function showToast(m) {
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
/* O avatar/menu vem de js/menu-conta.js — nada de #navUserSlot aqui. */
const admin = JSON.parse(localStorage.getItem("admin") || "null");
if (!admin) {
  setTimeout(() => {
    window.location.href = "entrar.html";
  }, 200);
}

/* Fallback só para não quebrar a renderização no instante anterior
   ao redirecionamento acima. */
const adminAtual = admin || {
  id: "u4",
  nome: "Administrador",
  email: "admin@alertaqueimada.mt.gov.br",
  perfil: "admin",
};
lucide.createIcons();

/* ============== MAPAS DE STATUS ============== */
const STATUS_MAP = {
  pendente: {
    label: "Pendente",
    cls: "badge-pendente",
    icon: "clock",
    color: "#f59e0b",
  },
  analise: {
    label: "Em análise",
    cls: "badge-analise",
    icon: "search",
    color: "#3b82f6",
  },
  em_andamento: {
    label: "Em andamento",
    cls: "badge-andamento",
    icon: "truck",
    color: "#e8622c",
  },
  concluida: {
    label: "Concluída",
    cls: "badge-concluida",
    icon: "check-circle-2",
    color: "#22c55e",
  },
  invalida: {
    label: "Inválida",
    cls: "badge-invalida",
    icon: "x-circle",
    color: "#dc2626",
  },
};
const TYPE_LABEL = {
  queimada: "Queimada",
  fumaca: "Fumaça densa",
  "fogo-controlado": "Fogo controlado",
};
const SEV_LABEL = {
  pequeno: "Pequeno",
  medio: "Médio",
  grande: "Grande",
  "muito-grande": "Muito grande",
};
const PERFIL_LABEL = {
  admin: "Administrador",
  bombeiro: "Bombeiro",
  cidadao: "Cidadão",
};
const PERFIL_CLS = {
  admin: "badge-admin",
  bombeiro: "badge-bombeiro",
  cidadao: "badge-cidadao",
};

/* ============== DADOS ============== */
let reports = AQServices.storage.safeList("reports");
let citizens = AQServices.storage.safeList("users").map((c) => ({
  ...c,
  id: c.id || "c_" + Math.random().toString(36).slice(2, 10),
  perfil: "cidadao",
  ativo: c.ativo !== false,
  criadoEm: c.criadoEm || c.createdAt || Date.now(),
}));

// Contas continuam locais; dados ilustrativos ficam em arquivo próprio.
let internalUsers = AQServices.storage.safeList("internal_users");
if (AQServices.demo.enabled() && localStorage.getItem("internal_users") === null) {
  internalUsers = AQDemo.internalUsers();
  AQServices.storage.write("internal_users", internalUsers);
}
let logs = AQServices.storage.safeList("audit_logs");

/* ============== PERSISTÊNCIA ============== */
function saveInternalUsers() {
  AQServices.storage.write("internal_users", internalUsers);
  window.dispatchEvent(new Event("aq-admin-data"));
}
function saveCitizens() {
  AQServices.storage.write("users", citizens);
  window.dispatchEvent(new Event("aq-admin-data"));
}
function saveLogs() {
  AQServices.storage.write("audit_logs", logs);
  window.dispatchEvent(new Event("aq-admin-data"));
}
function saveReports() {
  AQServices.reports.save(reports);
  window.dispatchEvent(new Event("aq-occurrences-changed"));
}
const MAX_LOGS = 500; // o localStorage não é infinito

function pushLog(acao, detalhe) {
  logs.push({
    quando: Date.now(),
    usuario: adminAtual.email,
    acao,
    detalhe,
  });
  /* Mantém só os 500 registros mais recentes */
  if (logs.length > MAX_LOGS) {
    logs.splice(0, logs.length - MAX_LOGS);
  }
  saveLogs();
  renderLogs();
}

/* Dados ilustrativos são opcionais; uma lista vazia continua vazia. */
if (window.AQServices.demo.enabled() && localStorage.getItem("reports") === null) {
  reports = window.AQDemo.reports();
  saveReports();
}
/* ============== FORMATAÇÃO ============== */
function fmtDate(ts) {
  if (ts === null || ts === undefined || ts === "") return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if (isNaN(d.getTime())) return "—";
  return (
    d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }) +
    " " +
    d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    })
  );
}

/* ============== INDICADORES ============== */
function renderStats() {
  const t = reports.length;
  const p = reports.filter((r) => ["pendente", "analise"].includes(r.status)).length;
  const d = reports.filter((r) => r.status === "concluida").length;
  const u = (citizens.length || 0) + internalUsers.length;
  document.getElementById("kTotal").textContent = t;
  document.getElementById("kPending").textContent = p;
  document.getElementById("kDone").textContent = d;
  document.getElementById("kUsers").textContent = u;
}

/* ============== OCORRÊNCIAS ============== */
let occStatusFilter = "";
function renderOcc() {
  const body = document.getElementById("occBody");
  let arr = [...reports].sort((a, b) => b.criadaEm - a.criadaEm);
  if (occStatusFilter) arr = arr.filter((r) => r.status === occStatusFilter);
  document.getElementById("occCount").textContent =
    `${arr.length} registro${arr.length !== 1 ? "s" : ""}`;
  if (arr.length === 0) {
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhuma ocorrência encontrada com esse filtro.</td></tr>`;
    return;
  }
  body.innerHTML = arr
    .map((r) => {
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
    })
    .join("");
  body.querySelectorAll('[data-action="view-occ"]').forEach((btn) => {
    btn.addEventListener("click", () => openOccDetails(btn.dataset.id));
  });
  lucide.createIcons();
}

/* ============== MODAL OCORRÊNCIA ============== */
const occModalOverlay = document.getElementById("occModalOverlay");
const occModalBody = document.getElementById("occModalBody");
const occModalProtocol = document.getElementById("occModalProtocol");
function openOccDetails(protocol) {
  const r = reports.find((x) => x.protocolo === protocol);
  if (!r) {
    showToast("Ocorrência não encontrada.");
    return;
  }
  const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
  const historico = r.historico || [
    {
      status: "pendente",
      data: r.criadaEm,
      nota: "Denúncia registrada.",
    },
  ];
  occModalProtocol.textContent = r.protocolo;
  occModalBody.innerHTML = `
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></div></div>
      <div class="info-item"><div class="label">Gravidade</div><div class="value">${AQ.esc(SEV_LABEL[r.gravidade]) || "—"}</div></div>
      <div class="info-item"><div class="label">Tipo</div><div class="value">${AQ.esc(TYPE_LABEL[r.tipo]) || "—"}</div></div>
      <div class="info-item"><div class="label">Registrada em</div><div class="value">${fmtDate(r.criadaEm)}</div></div>
      <div class="info-item" style="grid-column:1/-1">
        <div class="label">Local</div>
        <div class="value">${r.endereco ? AQ.esc(`${r.endereco.tipoVia ? r.endereco.tipoVia + " " : ""}${r.endereco.nomeVia || ""}, ${r.endereco.numeroOuKm || ""} — ${r.endereco.bairro || ""}, ${r.endereco.municipio || ""}`) : "—"}</div>
      </div>
      ${r.endereco?.pontoReferencia ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Ponto de referência</div><div class="value">${AQ.esc(r.endereco.pontoReferencia)}</div></div>` : ""}
      ${r.endereco?.coordenadas ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Coordenadas</div><div class="value" style="font-family:monospace">${r.endereco.coordenadas.latitude.toFixed(5)}, ${r.endereco.coordenadas.longitude.toFixed(5)}</div></div>` : ""}
      <div class="info-item" style="grid-column:1/-1">
        <div class="label">Descrição</div>
        <div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao) || (r.audio ? "Ouça o relato por voz abaixo." : "—")}</div>
      </div>
      <div class="info-item"><div class="label">Risco à vida</div><div class="value">${r.riscoAVida === true ? "Sim" : r.riscoAVida === false ? "Não" : "Não sei"}</div></div>
      <div class="info-item"><div class="label">Acesso</div><div class="value">${AQ.esc(r.acesso) || "—"}</div></div>
      ${!r.anonima && r.userEmail ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Denunciante</div><div class="value">${AQ.esc(r.userEmail)}</div></div>` : `<div class="info-item" style="grid-column:1/-1"><div class="label">Denunciante</div><div class="value" style="color:var(--muted)">Anônima</div></div>`}
    </div>

    <h4 style="font-size:13px;font-weight:800;margin:22px 0 10px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">Histórico</h4>
    <div class="timeline">
      ${historico
        .map(
          (h) => `
        <div class="tl-item">
          <div class="tl-dot"></div>
          <div class="tl-content">
            <p class="tl-status">${AQ.esc(STATUS_MAP[h.status]?.label || h.status)}</p>
            <p class="tl-date">${fmtDate(h.data)}</p>
            ${h.nota ? `<p class="tl-note">${AQ.esc(h.nota)}</p>` : ""}
          </div>
        </div>`,
        )
        .join("")}
    </div>
  `;
  window.FFAudio?.mount(occModalBody, r);
  occModalOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}
function closeOccModal() {
  window.FFAudio?.stopPlayback(occModalBody);
  occModalOverlay.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("occModalClose").addEventListener("click", closeOccModal);
document.getElementById("occModalCloseBtn").addEventListener("click", closeOccModal);
occModalOverlay.addEventListener("click", (e) => {
  if (e.target === occModalOverlay) closeOccModal();
});
document.getElementById("occStatusFilter").addEventListener("change", (e) => {
  occStatusFilter = e.target.value;
  renderOcc();
});

/* ============== USUÁRIOS ============== */
let userPerfilFilter = "";
let userStatusFilter = "";
function allUsers() {
  return [
    ...internalUsers.map((u) => ({
      ...u,
      _scope: "internal",
    })),
    ...citizens.map((u) => ({
      ...u,
      _scope: "citizen",
    })),
  ];
}
function renderUsers() {
  const body = document.getElementById("userBody");
  let arr = allUsers().sort((a, b) => b.criadoEm - a.criadoEm);
  if (userPerfilFilter) arr = arr.filter((u) => u.perfil === userPerfilFilter);
  if (userStatusFilter)
    arr = arr.filter((u) => (userStatusFilter === "ativo" ? u.ativo : !u.ativo));
  const totalRegistros = allUsers().length;
  const ativos = allUsers().filter((u) => u.ativo).length;
  document.getElementById("userCount").textContent =
    `${totalRegistros} usuário${totalRegistros !== 1 ? "s" : ""} · ${ativos} ativo${ativos !== 1 ? "s" : ""}`;
  if (arr.length === 0) {
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhum usuário encontrado com esse filtro.</td></tr>`;
    return;
  }
  body.innerHTML = arr
    .map((u) => {
      const cls = PERFIL_CLS[u.perfil] || "badge-cidadao";
      const rotuloLocal = PERFIL_LABEL[u.perfil] || "Cidadão";
      const isSelf = u.email === adminAtual.email;
      return `
      <tr class="${u.ativo ? "" : "inactive"}" data-id="${AQ.esc(u.id)}">
        <td><span class="td-title">${AQ.esc(u.nome) || "—"}</span>${isSelf ? '<span class="td-sub">(você)</span>' : ""}</td>
        <td>${AQ.esc(u.email) || "—"}</td>
        <td><span class="badge ${cls}">${AQ.esc(rotuloLocal)}</span></td>
        <td>
          <span class="badge ${u.ativo ? "badge-ativo" : "badge-inativo"}">
            <i data-lucide="${u.ativo ? "check-circle-2" : "ban"}"></i>${u.ativo ? "Ativo" : "Inativo"}
          </span>
        </td>
        <td><span class="td-sub">${fmtDate(u.criadoEm)}</span></td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-action="edit-user" data-id="${AQ.esc(u.id)}" title="Editar">
              <i data-lucide="pencil"></i>
            </button>
            <button class="icon-btn ${u.ativo ? "danger" : "success"}"
                    data-action="toggle-user"
                    data-id="${AQ.esc(u.id)}"
                    ${isSelf ? 'disabled title="Você não pode desativar sua própria conta"' : `title="${u.ativo ? "Desativar" : "Reativar"}"`}>
              <i data-lucide="${u.ativo ? "user-x" : "user-check"}"></i>
            </button>
          </div>
        </td>
      </tr>`;
    })
    .join("");
  body.querySelectorAll('[data-action="edit-user"]').forEach((btn) => {
    btn.addEventListener("click", () => openUserEdit(btn.dataset.id));
  });
  body.querySelectorAll('[data-action="toggle-user"]').forEach((btn) => {
    if (btn.disabled) return;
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
function findUser(id) {
  return allUsers().find((u) => u.id === id);
}
function updateUser(id, updates) {
  const idxI = internalUsers.findIndex((u) => u.id === id);
  if (idxI >= 0) {
    internalUsers[idxI] = {
      ...internalUsers[idxI],
      ...updates,
    };
    saveInternalUsers();
    return internalUsers[idxI];
  }
  const idxC = citizens.findIndex((u) => u.id === id);
  if (idxC >= 0) {
    citizens[idxC] = {
      ...citizens[idxC],
      ...updates,
    };
    saveCitizens();
    return citizens[idxC];
  }
  return null;
}

/* ============== MODAL EDITAR USUÁRIO ============== */
const userModalOverlay = document.getElementById("userModalOverlay");
const userModalSub = document.getElementById("userModalSub");
const editUserName = document.getElementById("editUserName");
const editUserEmail = document.getElementById("editUserEmail");
const editUserPerfil = document.getElementById("editUserPerfil");
const editUserStatus = document.getElementById("editUserStatus");
let editingUserId = null;
function openUserEdit(id) {
  const u = findUser(id);
  if (!u) {
    showToast("Usuário não encontrado.");
    return;
  }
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
function closeUserModal() {
  userModalOverlay.classList.remove("open");
  document.body.style.overflow = "";
  editingUserId = null;
}
document.getElementById("userModalClose").addEventListener("click", closeUserModal);
document.getElementById("userModalCancel").addEventListener("click", closeUserModal);
userModalOverlay.addEventListener("click", (e) => {
  if (e.target === userModalOverlay) closeUserModal();
});
document.getElementById("userModalSave").addEventListener("click", () => {
  if (!editingUserId) return;
  const nome = editUserName.value.trim();
  const email = editUserEmail.value.trim().toLowerCase();
  if (nome.length < 3) {
    showToast("Nome deve ter pelo menos 3 caracteres.");
    editUserName.focus();
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast("Informe um e-mail válido.");
    editUserEmail.focus();
    return;
  }

  // Evita duplicidade de e-mail
  const dup = allUsers().find((u) => u.email === email && u.id !== editingUserId);
  if (dup) {
    showToast("Já existe outro usuário com esse e-mail.");
    return;
  }
  const original = findUser(editingUserId);
  const isSelf = original?.email === adminAtual.email;
  const updates = {
    nome,
    email,
    perfil: isSelf ? original.perfil : editUserPerfil.value,
    ativo: isSelf ? original.ativo : editUserStatus.value === "ativo",
  };
  const updated = updateUser(editingUserId, updates);
  if (updated) {
    // Se editou a si mesmo, atualiza o admin logado
    if (isSelf) {
      const newAdmin = {
        ...adminAtual,
        nome: updates.nome,
        email: updates.email,
      };
      localStorage.setItem("admin", JSON.stringify(newAdmin));
      /* O header é do js/menu-conta.js: pedimos a ele para se redesenhar
         em vez de mexer no DOM do chip (que não existe mais aqui). */
      const btnNome = document.querySelector(".aq-btn-name");
      if (btnNome) btnNome.textContent = (updates.nome || "Conta").split(" ")[0];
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
const confirmIcon = document.getElementById("confirmIcon");
const confirmTitle = document.getElementById("confirmTitle");
const confirmMsg = document.getElementById("confirmMsg");
const confirmOk = document.getElementById("confirmOk");
const confirmCancel = document.getElementById("confirmCancel");
let confirmAction = null;
function openConfirm({
  icon = "alert-triangle",
  variant = "warning",
  title: titulo,
  message: mensagem,
  okLabel = "Confirmar",
  onOk,
}) {
  confirmIcon.className =
    "confirm-icon" + (variant === "danger" ? " danger" : variant === "success" ? " success" : "");
  confirmIcon.innerHTML = `<i data-lucide="${icon}"></i>`;
  confirmTitle.textContent = titulo;
  confirmMsg.textContent = mensagem;
  confirmOk.className = "btn " + (variant === "success" ? "btn-success" : "btn-danger");
  confirmOk.textContent = okLabel;
  confirmAction = onOk;
  confirmOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}
function closeConfirm() {
  confirmOverlay.classList.remove("open");
  document.body.style.overflow = "";
  confirmAction = null;
}
confirmCancel.addEventListener("click", closeConfirm);
confirmOverlay.addEventListener("click", (e) => {
  if (e.target === confirmOverlay) closeConfirm();
});
confirmOk.addEventListener("click", () => {
  if (typeof confirmAction === "function") confirmAction();
  closeConfirm();
});

/* ============== TOGGLE USER ATIVO/INATIVO ============== */
function confirmToggleUser(id) {
  const u = findUser(id);
  if (!u) return;
  if (u.email === adminAtual.email) {
    showToast("Você não pode desativar sua própria conta.");
    return;
  }
  if (u.ativo) {
    openConfirm({
      icon: "user-x",
      variant: "danger",
      title: "Desativar usuário?",
      message: `"${u.nome}" perderá acesso ao sistema até ser reativado. Você pode reverter isso a qualquer momento.`,
      okLabel: "Desativar",
      onOk: () => {
        updateUser(id, {
          ativo: false,
        });
        pushLog("Desativou usuário", u.email);
        showToast("Usuário desativado.");
        renderStats();
        renderUsers();
      },
    });
  } else {
    openConfirm({
      icon: "user-check",
      variant: "success",
      title: "Reativar usuário?",
      message: `"${u.nome}" voltará a ter acesso ao sistema com as mesmas permissões.`,
      okLabel: "Reativar",
      onOk: () => {
        updateUser(id, {
          ativo: true,
        });
        pushLog("Reativou usuário", u.email);
        showToast("Usuário reativado.");
        renderStats();
        renderUsers();
      },
    });
  }
}

/* ============== LOGS ============== */
function renderLogs() {
  const body = document.getElementById("logBody");
  const arr = [...logs].sort((a, b) => b.quando - a.quando).slice(0, 15);
  if (arr.length === 0) {
    body.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhuma ação registrada ainda.</td></tr>`;
    return;
  }
  body.innerHTML = arr
    .map(
      (l) => `
    <tr>
      <td><span class="td-sub">${fmtDate(l.quando)}</span></td>
      <td>${AQ.esc(l.usuario)}</td>
      <td><span class="td-title">${AQ.esc(l.acao)}</span></td>
      <td><span class="td-sub">${AQ.esc(l.detalhe) || "—"}</span></td>
    </tr>`,
    )
    .join("");
}

/* ============== CHARTS ============== */
let statusChart, cityChart;
function chartColors() {
  const cs = getComputedStyle(document.documentElement);
  return {
    text: cs.getPropertyValue("--text").trim() || "#231c14",
    muted: cs.getPropertyValue("--muted").trim() || "#847a6c",
    border: cs.getPropertyValue("--border").trim() || "#eae2d3",
    cardBg: cs.getPropertyValue("--card-bg").trim() || "#fff",
  };
}
function renderCharts() {
  /* A análise administrativa é renderizada por js/painel-admin.js. */
}
function updateChartColors() {
  if (statusChart || cityChart) renderCharts();
}

/* ============== MAPA DE CALOR / GOOGLE MAPS ============== */
const mapaOcorrencias = AQOccurrenceMap.create({
  onSelect: (protocol) => openOccDetails(protocol),
});
function updateHeatMapAdmin() {
  mapaOcorrencias?.setRecords(reports);
}
updateHeatMapAdmin();
window.addEventListener("storage", (eventoLocal) => {
  if (eventoLocal.key === "reports") {
    reports = AQServices.storage.safeList("reports");
    renderStats();
    renderOcc();
    updateHeatMapAdmin();
  }
});
window.addEventListener("aq-occurrences-changed", updateHeatMapAdmin);

/* ============== EXPORT CSV ============== */
/* Escapa uma célula de CSV: aspas duplicadas, campo entre aspas e
   prefixo ' em valores que começam com = + - @ (evita fórmula sendo
   executada ao abrir no Excel). */
function csvCell(valor) {
  let v = valor === null || valor === undefined ? "" : String(valor);
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}

/* A exportação é configurada na janela compartilhada de js/relatorios.js. */

/* ============== ESC ============== */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (occModalOverlay.classList.contains("open")) closeOccModal();
    if (userModalOverlay.classList.contains("open")) closeUserModal();
    if (confirmOverlay.classList.contains("open")) closeConfirm();
  }
});

/* ============== INIT ============== */
renderStats();
renderOcc();
renderUsers();
renderLogs();
renderCharts();
window.addEventListener("resize", () => {
  if (statusChart) statusChart.resize();
  if (cityChart) cityChart.resize();
});
/* GESTAO DADOS */
/* Métricas administrativas: apenas cadastros e auditoria, nunca GPS da denúncia. */
window.GestaoDados = (() => {
  const normalizarTexto = (valorLocal) =>
    String(valorLocal ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  function accounts(citizens, staff) {
    const seen = new Set();
    return [
      ...citizens.map((u) => ({
        ...u,
        perfil: "cidadao",
      })),
      ...staff,
    ]
      .filter((u) => {
        const chave = u.id || u.email;
        if (!chave || seen.has(chave)) return false;
        seen.add(chave);
        return true;
      })
      .map((u) => {
        const address = u.endereco || {},
          location = window.AQ?.localidade?.(address);
        return {
          id: u.id || u.email,
          perfil: u.perfil || "cidadao",
          ativo: u.ativo !== false,
          cidade: location
            ? location.nome
            : typeof address.cidade === "string"
              ? address.cidade.trim()
              : "",
          uf: location
            ? location.uf
            : typeof address.uf === "string"
              ? address.uf.trim().toUpperCase()
              : "",
          localidadePendente: !!location?.inconsistente,
          codigoIbge: location?.codigoIbge || null,
          criadoEm: u.criadoEm || u.createdAt || null,
        };
      });
  }
  function regions(usuarios, { uf = "", query: busca = "" } = {}) {
    const grupos = new Map();
    for (const u of usuarios) {
      if (!u.cidade) continue;
      if (uf && u.uf !== uf) continue;
      if (busca && !normalizarTexto(u.cidade + " " + u.uf).includes(normalizarTexto(busca)))
        continue;
      const chave = normalizarTexto(u.cidade) + "|" + u.uf;
      const grupo = grupos.get(chave) || {
        key: chave,
        cidade: u.cidade,
        uf: u.uf,
        total: 0,
        ativos: 0,
      };
      grupo.total++;
      if (u.ativo) grupo.ativos++;
      grupos.set(chave, grupo);
    }
    return [...grupos.values()].sort(
      (a, b) => b.total - a.total || a.cidade.localeCompare(b.cidade, "pt-BR"),
    );
  }
  function dayKey(valorLocal) {
    if (!valorLocal) return "";
    const d = new Date(valorLocal);
    return Number.isNaN(d.getTime())
      ? ""
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function series(usuarios, dias, agora = Date.now()) {
    const lista = [];
    for (let ago = dias - 1; ago >= 0; ago--) {
      const dataLocal = new Date(agora);
      dataLocal.setHours(0, 0, 0, 0);
      dataLocal.setDate(dataLocal.getDate() - ago);
      const chave = dayKey(dataLocal);
      lista.push({
        key: chave,
        date: dataLocal.getTime(),
        count: 0,
      });
    }
    const indiceLocal = new Map(lista.map((d) => [d.key, d]));
    for (const u of usuarios) {
      const dia = indiceLocal.get(dayKey(u.criadoEm));
      if (dia) dia.count++;
    }
    return lista;
  }
  function inPeriod(time, dias, agora = Date.now()) {
    if (!time) return false;
    const valorLocal = new Date(time).getTime(),
      inicio = new Date(agora);
    inicio.setHours(0, 0, 0, 0);
    inicio.setDate(inicio.getDate() - dias + 1);
    return Number.isFinite(valorLocal) && valorLocal >= inicio.getTime() && valorLocal <= agora;
  }
  return {
    accounts,
    regions,
    series,
    inPeriod,
    normalize: normalizarTexto,
  };
})();
/* GESTAO */
/* Gestão administrativa: cadastros, território e trilha de atividade. */
(() => {
  if (!document.body.classList.contains("admin-explorer")) return;
  const $ = (id) => document.getElementById(id),
    dados = window.GestaoDados;
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const ler = (chave) => (window.AQServices ? AQServices.storage.safeList(chave) : []);
  function ranking(destino, regions, limit = Infinity) {
    destino.replaceChildren();
    const max = Math.max(1, ...regions.map((g) => g.total));
    if (!regions.length) {
      const p = document.createElement("p");
      p.className = "empty-analysis";
      p.textContent = "Nenhum cadastro com município para este recorte.";
      destino.append(p);
      return;
    }
    regions.slice(0, limit).forEach((g, i) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "region-row";
      row.innerHTML = `<span class="region-order">${String(i + 1).padStart(2, "0")}</span><span class="region-name">${esc(g.cidade)}<small>${esc(g.uf || "UF não confirmada")} · ${g.ativos} ativos</small><i style="width:${Math.round((g.total / max) * 100)}%"></i></span><strong>${g.total}</strong>`;
      row.setAttribute(
        "aria-label",
        `${g.cidade}, ${g.uf || "UF não confirmada"}: ${g.total} cadastros`,
      );
      row.onclick = () => {
        $("gestaoUF").value = g.uf;
        $("gestaoCity").value = g.cidade;
        $("gestaoCity").aqMunicipio?.sync();
        $("aba-territorio").click();
        renderizarTerritorio();
      };
      destino.append(row);
    });
  }
  function geo(regions) {
    const destino = $("gestaoGeo");
    destino.replaceChildren();
    const totalRegistros = regions.reduce((n, g) => n + g.total, 0),
      max = Math.max(1, ...regions.map((g) => g.total));
    $("gestaoGeoNote").textContent =
      regions.length > 8
        ? `Os 8 municípios com mais cadastros neste recorte. Participação calculada sobre ${totalRegistros} contas com município.`
        : "Compare o número de contas e a participação de cada município no recorte.";
    if (!regions.length) {
      const empty = document.createElement("p");
      empty.className = "territory-empty";
      empty.textContent = usuarios.length
        ? "Nenhum município encontrado. Limpe os filtros ou confira os dados dos cadastros."
        : "A distribuição aparecerá quando houver contas com município informado.";
      destino.append(empty);
    }
    regions.slice(0, 8).forEach((g) => {
      const row = document.createElement("div");
      row.className = "territory-bar-row";
      row.setAttribute("role", "listitem");
      const share = (totalRegistros ? (g.total / totalRegistros) * 100 : 0).toLocaleString(
        "pt-BR",
        {
          maximumFractionDigits: 1,
        },
      );
      const cabecalhoLocal = document.createElement("div");
      cabecalhoLocal.className = "territory-bar-heading";
      const rotuloLocal = document.createElement("span");
      rotuloLocal.textContent = g.cidade;
      const uf = document.createElement("small");
      uf.textContent = g.uf || "UF não confirmada";
      rotuloLocal.append(uf);
      const quantidade = document.createElement("strong");
      quantidade.textContent = `${g.total} ${g.total === 1 ? "conta" : "contas"}`;
      cabecalhoLocal.append(rotuloLocal, quantidade);
      const track = document.createElement("div");
      track.className = "territory-bar-track";
      track.setAttribute("aria-hidden", "true");
      const fill = document.createElement("i");
      fill.style.width = (g.total / max) * 100 + "%";
      track.append(fill);
      const rodape = document.createElement("p");
      rodape.textContent = `${share}% do recorte · ${g.ativos} ${g.ativos === 1 ? "conta ativa" : "contas ativas"}`;
      row.append(cabecalhoLocal, track, rodape);
      destino.append(row);
    });
    const insight = $("gestaoTerritoryInsight");
    insight.replaceChildren();
    const lead = document.createElement("strong");
    lead.className = "territory-leader";
    lead.textContent = regions[0] ? regions[0].cidade : "Sem dados neste recorte";
    const detail = document.createElement("p");
    detail.textContent = regions[0]
      ? `${regions[0].uf || "UF não informada"} · ${regions[0].total} ${regions[0].total === 1 ? "conta cadastrada" : "contas cadastradas"}, equivalente a ${(
          (regions[0].total / totalRegistros) *
          100
        ).toLocaleString("pt-BR", {
          maximumFractionDigits: 1,
        })}% do recorte.${regions.length > 1 && regions[1].total === regions[0].total ? " Há outros municípios com a mesma quantidade." : ""}`
      : "Selecione outro estado ou tente uma busca diferente.";
    const reach = document.createElement("p");
    reach.className = "territory-reach";
    reach.textContent = `${regions.length} ${regions.length === 1 ? "município representado" : "municípios representados"} · ${totalRegistros} ${totalRegistros === 1 ? "conta" : "contas"}`;
    insight.append(lead, detail, reach);
    const faltantes = usuarios.filter((u) => !u.cidade).length;
    $("gestaoTerritoryMissing").textContent =
      `Na base completa: ${faltantes} ${faltantes === 1 ? "conta sem município informado" : "contas sem município informado"}. ${usuarios.filter((u) => u.localidadePendente).length} com município/UF não confirmados; esses registros ficam fora dos recortes por UF. Nenhum dado original foi regravado.`;
  }
  let usuarios = [];
  function renderizarTerritorio() {
    const regions = dados.regions(usuarios, {
      uf: $("gestaoUF").value,
      query: $("gestaoCity").value,
    });
    ranking($("gestaoRegions"), regions);
    geo(regions);
    $("gestaoTerritoryCount").textContent =
      `${regions.length} municípios · ${regions.reduce((n, g) => n + g.total, 0)} cadastros`;
  }
  function renderizar() {
    let admin = null;
    try {
      admin = JSON.parse(localStorage.getItem("admin") || "null");
    } catch {}
    if (!admin || admin.perfil !== "admin" || admin.ativo === false) return;
    usuarios = dados.accounts(ler("users"), ler("internal_users"));
    const logs = ler("audit_logs"),
      dias = Number($("gestaoPeriod").value) || 30;
    $("gestaoTotal").textContent = usuarios.length;
    $("gestaoCitizens").textContent = usuarios.filter((u) => u.perfil === "cidadao").length;
    $("gestaoStaff").textContent = usuarios.filter((u) => u.perfil !== "cidadao").length;
    $("gestaoAccess").textContent = logs.filter(
      (l) =>
        dados.inPeriod(l.quando, dias) && /login realizado|entrou no sistema/i.test(l.acao || ""),
    ).length;
    $("gestaoAccessPeriod").textContent = `eventos de login nos últimos ${dias} dias`;
    const ativoLocal = usuarios.filter((u) => u.ativo).length;
    $("gestaoActive").textContent = ativoLocal;
    $("gestaoInactive").textContent = usuarios.length - ativoLocal;
    $("gestaoActiveBar").style.width =
      (usuarios.length ? (ativoLocal / usuarios.length) * 100 : 0) + "%";
    const withoutCity = usuarios.filter((u) => !u.cidade).length;
    $("gestaoMissing").textContent =
      `${withoutCity} contas sem município informado. A localização não é estimada pelo endereço das denúncias.`;
    const trend = dados.series(usuarios, dias),
      max = Math.max(1, ...trend.map((d) => d.count));
    $("gestaoNew").textContent = trend.reduce((n, d) => n + d.count, 0);
    $("gestaoTrendNote").textContent =
      `Cadastros com data conhecida nos últimos ${dias} dias. Acessos são eventos registrados, não usuários online.`;
    $("gestaoTrend").replaceChildren();
    trend.forEach((dia) => {
      const bar = document.createElement("span");
      bar.className = "day-bar";
      bar.style.setProperty("--bar-height", (dia.count / max) * 100 + "%");
      bar.title = new Date(dia.date).toLocaleDateString("pt-BR") + ": " + dia.count + " cadastros";
      bar.setAttribute("aria-hidden", "true");
      const fill = document.createElement("i");
      bar.append(fill);
      $("gestaoTrend").append(bar);
    });
    $("gestaoTrend").setAttribute(
      "aria-label",
      `Novos cadastros nos últimos ${dias} dias: ${trend.map((d) => new Date(d.date).toLocaleDateString("pt-BR") + ": " + d.count).join("; ")}`,
    );
    $("gestaoFirstDay").textContent = new Date(trend[0].date).toLocaleDateString("pt-BR");
    $("gestaoLastDay").textContent = "hoje";
    ranking($("gestaoTopRegions"), dados.regions(usuarios), 5);
    const recent = logs
      .filter((l) => dados.inPeriod(l.quando, dias))
      .sort((a, b) => b.quando - a.quando)
      .slice(0, 5);
    $("gestaoRecent").replaceChildren();
    if (!recent.length) $("gestaoRecent").textContent = "Nenhuma atividade registrada no período.";
    recent.forEach((log) => {
      const row = document.createElement("article");
      row.innerHTML = `<time>${esc(
        new Date(log.quando).toLocaleString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
      )}</time><div><strong>${esc(log.acao || "Ação registrada")}</strong><p>${esc(log.usuario || "Sistema")}</p></div>`;
      $("gestaoRecent").append(row);
    });
    AQ.preencherUF($("gestaoUF"), {
      allLabel: "Todas as UFs",
      selected: $("gestaoUF").value,
    });
    renderizarTerritorio();
    $("gestaoUpdated").textContent =
      " / atualizado " +
      new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
  }
  $("gestaoRefresh").onclick = renderizar;
  $("gestaoPeriod").onchange = renderizar;
  $("gestaoUF").onchange = renderizarTerritorio;
  $("gestaoCity").oninput = renderizarTerritorio;
  $("gestaoClearTerritory").onclick = () => {
    $("gestaoUF").value = "";
    $("gestaoCity").value = "";
    $("gestaoCity").aqMunicipio?.clear();
    renderizarTerritorio();
  };
  $("gestaoManage").onclick = () => $("aba-usuarios").click();
  $("gestaoExplore").onclick = () => $("aba-territorio").click();
  $("gestaoAudit").onclick = () => $("aba-auditoria").click();
  window.addEventListener("storage", renderizar);
  window.addEventListener("aq-admin-data", renderizar);
  renderizar();
})();

/* Ajustes de leitura e navegação do administrador em telas menores. */
(() => {
  const menu = document.getElementById("mainNav"),
    botao = document.getElementById("menuBtn");
  const fecharMenu = () => {
    menu.classList.remove("open");
    botao.setAttribute("aria-expanded", "false");
  };
  menu.querySelectorAll("a").forEach((ligacao) =>
    ligacao.addEventListener("click", () => {
      if (innerWidth <= 1024) fecharMenu();
    }),
  );
  window.addEventListener("resize", () => {
    if (innerWidth > 1024) fecharMenu();
  });
  document.addEventListener(
    "click",
    (evento) => {
      if (
        innerWidth > 1024 ||
        !menu.classList.contains("open") ||
        menu.contains(evento.target) ||
        botao.contains(evento.target) ||
        document.querySelector("dialog[open],.aq-overlay.open,.modal-overlay.open")
      )
        return;
      fecharMenu();
    },
    true,
  );
  document.querySelectorAll(".table-wrap table").forEach((tabela) => {
    tabela.setAttribute("role", "table");
    const cabecalho = tabela.querySelector("thead"),
      corpo = tabela.querySelector("tbody");
    if (!cabecalho || !corpo) return;
    cabecalho.setAttribute("role", "rowgroup");
    corpo.setAttribute("role", "rowgroup");
    const titulos = [...cabecalho.querySelectorAll("th")].map((celula) =>
      celula.textContent.trim(),
    );
    cabecalho.querySelectorAll("tr").forEach((linha) => linha.setAttribute("role", "row"));
    cabecalho
      .querySelectorAll("th")
      .forEach((celula) => celula.setAttribute("role", "columnheader"));
    const rotular = () => {
      corpo.querySelectorAll("tr").forEach((linha) => {
        linha.setAttribute("role", "row");
        [...linha.children].forEach((celula, indice) => {
          if (celula.tagName !== "TD") return;
          celula.setAttribute("role", "cell");
          if (celula.colSpan > 1) return;
          celula.dataset.rotulo = titulos[indice] || "";
          celula.dataset.acoes = String(/^ações$/i.test(titulos[indice] || ""));
        });
      });
    };
    rotular();
    new MutationObserver(rotular).observe(corpo, {
      childList: true,
      subtree: true,
    });
  });
})();
