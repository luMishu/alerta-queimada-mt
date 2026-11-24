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
const mainNav = document.getElementById("mainNav"),
  menuBtn = document.getElementById("menuBtn");
menuBtn.addEventListener("click", () => {
  const o = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", o ? "true" : "false");
});

/* ============== SESSÃO DO OPERADOR ============== */
/* O avatar/menu vem de js/menu-conta.js — esta página não escreve
   mais em #navUserSlot. Aqui só resolvemos quem está logado e o
   que essa pessoa pode fazer. */
const operador =
  JSON.parse(localStorage.getItem("operador") || "null") ||
  JSON.parse(localStorage.getItem("admin") || "null");
if (!operador) {
  // Sem sessão de bombeiro/admin → volta para o login
  setTimeout(() => {
    window.location.href = "entrar.html";
  }, 200);
}

/* Só bombeiro e admin alteram status de ocorrência. Qualquer outro
   perfil (ou sessão inativa) fica em modo somente leitura. */
function podeAtualizarStatus() {
  if (!operador) return false;
  if (operador.ativo === false) return false;
  return operador.perfil === "bombeiro" || operador.perfil === "admin";
}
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
const SEV_MAP = {
  pequeno: {
    label: "Pequeno",
    cls: "sev-pequeno",
    weight: 1,
  },
  medio: {
    label: "Médio",
    cls: "sev-medio",
    weight: 2,
  },
  grande: {
    label: "Grande",
    cls: "sev-grande",
    weight: 3,
  },
  "muito-grande": {
    label: "Muito grande",
    cls: "sev-muito-grande",
    weight: 4,
  },
};
const TYPE_LABEL = {
  queimada: "Queimada",
  fumaca: "Fumaça densa",
  "fogo-controlado": "Fogo controlado",
};

/* ============== DADOS ============== */
let allReports = AQServices.storage.safeList("reports");
function saveReports() {
  AQServices.reports.save(allReports);
}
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

/* ============== FILTROS ============== */
let fStatus = "",
  fSeverity = "",
  fSearch = "",
  fSort = "recent",
  fFrom = "",
  fTo = "";
function filtered() {
  let arr = [...allReports];
  const invalid = !!(fFrom && fTo && fFrom > fTo);
  document.getElementById("opsDateError").textContent = invalid
    ? "A data inicial deve ser anterior ou igual à final."
    : "";
  if (invalid) return [];
  if (fFrom) arr = arr.filter((r) => r.criadaEm >= new Date(fFrom + "T00:00:00").getTime());
  if (fTo) {
    const fim = new Date(fTo + "T00:00:00");
    fim.setDate(fim.getDate() + 1);
    arr = arr.filter((r) => r.criadaEm < fim.getTime());
  }
  if (fStatus) arr = arr.filter((r) => r.status === fStatus);
  if (fSeverity) arr = arr.filter((r) => r.gravidade === fSeverity);
  if (fSearch) {
    const q = fSearch.toLowerCase();
    arr = arr.filter(
      (r) =>
        (r.protocolo || "").toLowerCase().includes(q) ||
        (r.descricao || "").toLowerCase().includes(q) ||
        (r.endereco?.municipio || "").toLowerCase().includes(q) ||
        (r.endereco?.bairro || "").toLowerCase().includes(q) ||
        (r.endereco?.nomeVia || "").toLowerCase().includes(q),
    );
  }
  if (fSort === "recent") arr.sort((a, b) => b.criadaEm - a.criadaEm);
  else if (fSort === "old") arr.sort((a, b) => a.criadaEm - b.criadaEm);
  else if (fSort === "severity")
    arr.sort((a, b) => (SEV_MAP[b.gravidade]?.weight || 0) - (SEV_MAP[a.gravidade]?.weight || 0));
  return arr;
}
function renderStats() {
  const t = allReports.length;
  const p = allReports.filter((r) => r.status === "pendente").length;
  const a = allReports.filter((r) => r.status === "analise").length;
  const e = allReports.filter((r) => r.status === "em_andamento").length;
  const c = allReports.filter((r) => r.status === "concluida").length;
  document.getElementById("sTotal").textContent = t;
  document.getElementById("sPend").textContent = p;
  document.getElementById("sAna").textContent = a;
  document.getElementById("sAnd").textContent = e;
  document.getElementById("sConc").textContent = c;
}
function renderTable() {
  const body = document.getElementById("tableBody");
  const wrap = document.getElementById("tableWrap");
  const empty = document.getElementById("emptyState");
  const linhas = filtered();
  if (linhas.length === 0) {
    wrap.style.display = "none";
    empty.style.display = "block";
    lucide.createIcons();
    return;
  }
  wrap.style.display = "block";
  empty.style.display = "none";
  body.innerHTML = linhas
    .map((r) => {
      const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
      const sv = SEV_MAP[r.gravidade] || {
        label: "Não informada",
        cls: "",
        weight: 0,
      };
      const tipo = TYPE_LABEL[r.tipo] || "Ocorrência";
      const mun = r.endereco?.municipio || "—";
      const bairro = r.endereco?.bairro || "";
      return `
      <tr data-id="${AQ.esc(r.protocolo)}">
        <td><span class="td-protocol">${AQ.esc(r.protocolo)}</span></td>
        <td>
          <span class="td-title">${AQ.esc(tipo)}</span>
          <span class="td-sub">${AQ.esc((r.descricao || "").substring(0, 42))}${(r.descricao || "").length > 42 ? "…" : ""}</span>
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
    })
    .join("");
  body.querySelectorAll("tr[data-id]").forEach((tr) => {
    tr.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      openDetails(tr.dataset.id);
    });
  });
  body.querySelectorAll('[data-action="open"]').forEach((b) => {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      openDetails(b.dataset.id);
    });
  });
  lucide.createIcons();
}

/* ============== MODAL ============== */
const modalOverlay = document.getElementById("modalOverlay");
const modalBody = document.getElementById("modalBody");
const modalProtocol = document.getElementById("modalProtocol");
let currentProtocol = null;
function openDetails(protocol) {
  const r = allReports.find((x) => x.protocolo === protocol);
  if (!r) return;
  currentProtocol = protocol;
  const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
  const sv = SEV_MAP[r.gravidade] || {
    label: "Não informada",
    cls: "",
    weight: 0,
  };
  const historico = r.historico || [
    {
      status: "pendente",
      data: r.criadaEm,
      nota: "Denúncia registrada.",
    },
  ];
  modalProtocol.textContent = r.protocolo || "—";
  modalBody.innerHTML = `
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></div></div>
      <div class="info-item"><div class="label">Gravidade</div><div class="value">${AQ.esc(sv.label)}</div></div>
      <div class="info-item"><div class="label">Tipo</div><div class="value">${AQ.esc(TYPE_LABEL[r.tipo] || "—")}</div></div>
      <div class="info-item"><div class="label">Registrada</div><div class="value">${fmtDate(r.criadaEm)}</div></div>
      <div class="info-item" style="grid-column:1/-1"><div class="label">Local</div><div class="value">${r.endereco ? AQ.esc(`${r.endereco.tipoVia || ""} ${r.endereco.nomeVia || ""}, ${r.endereco.numeroOuKm || ""} — ${r.endereco.bairro || ""}, ${r.endereco.municipio || ""}`) : "—"}</div></div>
      ${r.endereco?.coordenadas ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Coordenadas</div><div class="value" style="font-family:monospace">${r.endereco.coordenadas.latitude.toFixed(5)}, ${r.endereco.coordenadas.longitude.toFixed(5)}</div></div>` : ""}
      <div class="info-item" style="grid-column:1/-1"><div class="label">Descrição</div><div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(r.descricao) || (r.audio ? "Ouça o relato por voz abaixo." : "—")}</div></div>
      <div class="info-item"><div class="label">Risco à vida</div><div class="value">${r.riscoAVida === true ? "Sim" : r.riscoAVida === false ? "Não" : "Não sei"}</div></div>
      <div class="info-item"><div class="label">Acesso</div><div class="value">${AQ.esc(r.acesso) || "—"}</div></div>
    </div>

    <h4 style="font-size:13px;font-weight:800;margin:20px 0 10px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">Atualizar status</h4>
    <div class="field">
      <label for="newStatus">Novo status</label>
      <select id="newStatus">
        <option value="pendente" ${r.status === "pendente" ? "selected" : ""}>Pendente</option>
        <option value="analise" ${r.status === "analise" ? "selected" : ""}>Em análise</option>
        <option value="em_andamento" ${r.status === "em_andamento" ? "selected" : ""}>Em andamento</option>
        <option value="concluida" ${r.status === "concluida" ? "selected" : ""}>Concluída</option>
        <option value="invalida" ${r.status === "invalida" ? "selected" : ""}>Inválida</option>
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
      ${historico
        .map(
          (h, i) => `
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
  window.FFAudio?.mount(modalBody, r);
  modalOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
  const btnSalvar = document.getElementById("saveStatusBtn");
  if (!podeAtualizarStatus()) {
    btnSalvar.disabled = true;
    btnSalvar.title = "Seu perfil não tem permissão para alterar o status.";
    btnSalvar.style.opacity = ".55";
    btnSalvar.style.cursor = "not-allowed";
  }
  btnSalvar.addEventListener("click", () => {
    /* Checa de novo na hora do clique: o admin pode ter desativado a
       conta entre a abertura do modal e o salvamento. */
    if (!podeAtualizarStatus()) {
      showToast("Você não tem permissão para atualizar esta ocorrência.");
      return;
    }
    const ns = document.getElementById("newStatus").value;
    const nt = document.getElementById("newNote").value.trim();
    const idx = allReports.findIndex((x) => x.protocolo === currentProtocol);
    if (idx < 0) return;
    const snapshot = JSON.parse(JSON.stringify(allReports[idx]));
    const old = allReports[idx].status;
    if (ns !== old || nt) {
      allReports[idx].status = ns;
      allReports[idx].historico = allReports[idx].historico || [
        {
          status: "pendente",
          data: allReports[idx].criadaEm,
          nota: "Denúncia registrada.",
        },
      ];
      allReports[idx].historico.push({
        status: ns,
        data: Date.now(),
        nota: nt || `Status alterado para "${STATUS_MAP[ns].label}".`,
      });
      try {
        saveReports();
      } catch (erro) {
        allReports[idx] = snapshot;
        showToast(erro.message);
        return;
      }
      showToast("Ocorrência atualizada!");
      renderStats();
      refreshAll();
      closeModal();
    } else {
      showToast("Nenhuma alteração para salvar.");
    }
  });
}
function closeModal() {
  window.FFAudio?.stopPlayback(modalBody);
  modalOverlay.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("modalClose").addEventListener("click", closeModal);
document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});

/* ============== MAPA DE CALOR / GOOGLE MAPS ============== */
const mapaOcorrencias = AQOccurrenceMap.create({
  onSelect: (protocol) => openDetails(protocol),
});
function updateHeatMap() {
  mapaOcorrencias?.setRecords(filtered());
}
window.addEventListener("storage", (evento) => {
  if (evento.key === "reports") {
    allReports = AQServices.storage.safeList("reports");
    renderStats();
    refreshAll();
  }
});

/* ============== EVENTOS (filtros) ============== */
function refreshAll() {
  renderTable();
  updateHeatMap();
}

/* Busca com debounce: não refiltra a tabela a cada tecla */
const buscarComDebounce = AQ.debounce((valor) => {
  fSearch = valor;
  refreshAll();
}, 250);
document.getElementById("searchInput").addEventListener("input", (e) => {
  buscarComDebounce(e.target.value);
});
document.getElementById("filterStatus").addEventListener("change", (e) => {
  fStatus = e.target.value;
  refreshAll();
});
document.getElementById("filterSeverity").addEventListener("change", (e) => {
  fSeverity = e.target.value;
  refreshAll();
});
document.getElementById("sortBy").addEventListener("change", (e) => {
  fSort = e.target.value;
  renderTable();
});
document.getElementById("refreshBtn").addEventListener("click", () => {
  allReports = AQServices.storage.safeList("reports");
  renderStats();
  refreshAll();
  showToast("Lista atualizada.");
});

/* Exemplos só entram por escolha explícita e não recriam listas esvaziadas. */
if (AQServices.demo.enabled() && localStorage.getItem("reports") === null) {
  allReports = AQDemo.reports();
  saveReports();
}
document.getElementById("opsFrom").addEventListener("change", (evento) => {
  fFrom = evento.target.value;
  refreshAll();
});
document.getElementById("opsTo").addEventListener("change", (evento) => {
  fTo = evento.target.value;
  refreshAll();
});
/* ============== INIT ============== */
renderStats();
renderTable();
updateHeatMap();
lucide.createIcons();
