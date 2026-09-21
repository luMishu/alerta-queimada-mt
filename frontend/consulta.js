    lucide.createIcons();

/* ============ UTILS ============ */
const toast = document.getElementById("toast");
function showToast(m){
  toast.textContent = m;
  toast.classList.add("show");
  clearTimeout(window.tt);
  window.tt = setTimeout(() => toast.classList.remove("show"), 3000);
}

const htmlEl = document.documentElement;
/* ============ MENU ============ */
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
menuBtn.addEventListener("click", () => {
  const o = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", o ? "true" : "false");
});

/* ============ NAV USER ============ */
/* O avatar/menu do usuário logado é montado por js/user-menu.js.
   Aqui só cuidamos do botão "Entrar" para quem NÃO tem sessão. */
const navUserSlot = document.getElementById("navUserSlot");
const currentUser = JSON.parse(localStorage.getItem("user") || "null");
if(!currentUser && navUserSlot){
  navUserSlot.innerHTML = `<a href="login.html" class="btn btn-outline">Entrar</a>`;
}
lucide.createIcons();

/* ============ STATUS MAP ============ */
const STATUS_MAP = {
  pendente:     { label:"Pendente",     cls:"badge-pendente",  icon:"clock",           color:"#f59e0b" },
  analise:      { label:"Em análise",   cls:"badge-analise",   icon:"search",          color:"#3b82f6" },
  em_andamento: { label:"Em andamento", cls:"badge-andamento", icon:"truck",           color:"#e8622c" },
  concluida:    { label:"Concluída",    cls:"badge-concluida", icon:"check-circle-2",  color:"#22c55e" },
  invalida:     { label:"Inválida",     cls:"badge-invalida",  icon:"x-circle",        color:"#dc2626" }
};
const TYPE_LABEL = { "queimada":"Queimada","fumaca":"Fumaça densa","fogo-controlado":"Fogo controlado" };
const SEV_MAP = {
  "pequeno":"Pequeno", "medio":"Médio", "grande":"Grande", "muito-grande":"Muito grande"
};

/* ============ FORMAT ============ */
function fmtDate(ts){
  if(ts === null || ts === undefined || ts === "") return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if(isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { day:"2-digit", month:"long", year:"numeric" }) +
         " às " + d.toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
}

/* ============ MOCK CONSULTA (substitui por API no backend) ============ */
async function consultarProtocolo(protocolo){
  // Em produção: fetch(`/api/public/denuncias/${protocolo}`)
  // Aqui: leitura do localStorage + simulação de latência
  await new Promise(r => setTimeout(r, 500));

  const reports = JSON.parse(localStorage.getItem("reports") || "[]");
  const found = reports.find(r => 
    (r.protocolo || "").toUpperCase() === protocolo.toUpperCase()
  );

  if(!found) return null;

  // ⚠️ Mascaramento de dados sensíveis (LGPD + segurança)
  // A consulta pública NÃO expõe coordenadas exatas, mídia, contato.
  return {
    protocolo: found.protocolo,
    status: found.status,
    criadaEm: found.criadaEm,
    tipo: found.tipo,
    gravidade: found.gravidade,
    descricao: found.descricao,
    // Localização aproximada (só município + bairro)
    local: found.endereco ? {
      municipio: found.endereco.municipio || "—",
      bairro: found.endereco.bairro || "—"
    } : null,
    historico: (Array.isArray(found.historico) && found.historico.length)
      ? found.historico
      : [{ status: found.status || "pendente", data: found.criadaEm,
           nota: "Denúncia registrada no sistema e aguardando triagem." }]
  };
}

/* ============ RATE LIMIT LOCAL ============ */
const RL_KEY = "consulta_rl";
const RL_LIMIT = 5;
const RL_WINDOW_MS = 60 * 1000; // 1 minuto

/* O limite conta apenas TENTATIVAS QUE FALHARAM (protocolo inválido ou
   não encontrado). Consulta bem-sucedida não gasta cota e ainda limpa o
   contador — quem acertou o protocolo não é quem estamos tentando barrar. */
function rateLimitBloqueado(){
  const now = Date.now();
  const rl = JSON.parse(localStorage.getItem(RL_KEY) || "{}");
  const arr = (rl.attempts || []).filter(t => now - t < RL_WINDOW_MS);
  localStorage.setItem(RL_KEY, JSON.stringify({ attempts: arr }));
  return arr.length >= RL_LIMIT;
}

function registrarFalha(){
  const now = Date.now();
  const rl = JSON.parse(localStorage.getItem(RL_KEY) || "{}");
  const arr = (rl.attempts || []).filter(t => now - t < RL_WINDOW_MS);
  arr.push(now);
  localStorage.setItem(RL_KEY, JSON.stringify({ attempts: arr }));
}

function limparRateLimit(){
  localStorage.removeItem(RL_KEY);
}

/* ============ VALIDAÇÃO DE PROTOCOLO ============ */
// Aceita: QMD-2026-A1B2C3, QMD-2026-000101, GMS: 2026 000123, etc.
const PROTOCOL_REGEX = /^[A-Z]{3}[-\s:]?\d{4}[-\s:]?[A-Z0-9]{4,8}$/i;

function normalizeProtocol(str){
  return str.trim().toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/:+/g, "-")
    .replace(/-+/g, "-");
}

/* ============ UI ============ */
const searchForm    = document.getElementById("searchForm");
const protocolInput = document.getElementById("protocolInput");
const protocolField = document.getElementById("protocolField");
const protocolError = document.getElementById("protocolError");
const resultBlock   = document.getElementById("resultBlock");
const notFoundBlock = document.getElementById("notFoundBlock");
const rateWarning   = document.getElementById("rateWarning");
const clearBtn      = document.getElementById("clearBtn");

function clearResults(){
  resultBlock.classList.remove("visible");
  notFoundBlock.classList.remove("visible");
}

function hideError(){
  protocolField.classList.remove("error");
}

protocolInput.addEventListener("input", (e) => {
  // Auto uppercase enquanto digita
  const pos = e.target.selectionStart;
  e.target.value = e.target.value.toUpperCase();
  e.target.setSelectionRange(pos, pos);
  hideError();
  rateWarning.classList.remove("visible");
  clearResults();
});

clearBtn.addEventListener("click", () => {
  protocolInput.value = "";
  hideError();
  clearResults();
  rateWarning.classList.remove("visible");
  protocolInput.focus();
  showToast("Consulta limpa.");
});

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const raw = protocolInput.value.trim();
  if(!raw){
    protocolField.classList.add("error");
    protocolInput.focus();
    return;
  }

  if(rateLimitBloqueado()){
    rateWarning.classList.add("visible");
    showToast("Muitas tentativas sem sucesso. Aguarde um minuto.");
    return;
  }

  const normalized = normalizeProtocol(raw);
  if(!PROTOCOL_REGEX.test(normalized)){
    protocolField.classList.add("error");
    protocolError.textContent = "Protocolo inválido. Use o formato QMD-AAAA-XXXXXX.";
    registrarFalha();
    return;
  }

  hideError();
  clearResults();

  // Loading
  const submitBtn = searchForm.querySelector('button[type="submit"]');
  const originalHTML = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '<i data-lucide="loader-2"></i> Consultando...';
  lucide.createIcons();

  try {
    const data = await consultarProtocolo(normalized);

    if(!data){
      registrarFalha();                 // só falha consome a cota
      notFoundBlock.classList.add("visible");
      notFoundBlock.scrollIntoView({ behavior:"smooth", block:"center" });
    } else {
      limparRateLimit();                // acertou: zera o contador
      renderResult(data);
      resultBlock.classList.add("visible");
      resultBlock.scrollIntoView({ behavior:"smooth", block:"start" });
    }
  } catch(err) {
    showToast("Erro ao consultar. Tente novamente.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHTML;
    lucide.createIcons();
  }
});

function renderResult(data){
  // Protocolo e data
  document.getElementById("rProtocol").textContent = data.protocolo || "—";
  document.getElementById("rDate").textContent = "Registrada em " + fmtDate(data.criadaEm);

  // Status
  const st = STATUS_MAP[data.status] || STATUS_MAP.pendente;
  const statusEl = document.getElementById("rStatus");
  statusEl.className = "badge " + st.cls;
  statusEl.innerHTML = `<i data-lucide="${st.icon}"></i> ${st.label}`;

  // Info grid
  const tipo = TYPE_LABEL[data.tipo] || "—";
  const gravidade = SEV_MAP[data.gravidade] || "—";
  const municipio = data.local?.municipio || "—";
  const bairro = data.local?.bairro || "—";

  document.getElementById("rInfoGrid").innerHTML = `
    <div class="info-item">
      <div class="label">Tipo de ocorrência</div>
      <div class="value">${AQ.esc(tipo)}</div>
    </div>
    <div class="info-item">
      <div class="label">Gravidade estimada</div>
      <div class="value">${AQ.esc(gravidade)}</div>
    </div>
    <div class="info-item">
      <div class="label">Município</div>
      <div class="value">${AQ.esc(municipio)}</div>
    </div>
    <div class="info-item">
      <div class="label">Bairro / região</div>
      <div class="value">${AQ.esc(bairro)}</div>
    </div>
    <div class="info-item" style="grid-column:1/-1">
      <div class="label">Descrição registrada</div>
      <div class="value" style="font-weight:500;line-height:1.55">${AQ.esc(data.descricao) || "—"}</div>
    </div>
  `;

  // Timeline
  const historico = (Array.isArray(data.historico) ? [...data.historico] : [])
    .sort((a,b) => (a.data || 0) - (b.data || 0));
  const lastIdx = historico.length - 1;

  document.getElementById("rTimeline").innerHTML = historico.map((h, i) => {
    const s = STATUS_MAP[h.status] || STATUS_MAP.pendente;
    const isLast = i === lastIdx;
    const dotCls = isLast ? "done" : "pending";
    return `
      <div class="tl-item">
        <div class="tl-dot ${dotCls}"></div>
        <div class="tl-content">
          <p class="tl-status">${AQ.esc(s.label)}</p>
          <p class="tl-date">${fmtDate(h.data)}</p>
          ${h.nota ? `<p class="tl-note">${AQ.esc(h.nota)}</p>` : ""}
        </div>
      </div>
    `;
  }).join("");

  lucide.createIcons();
}

/* ============ PREFILL VIA QUERY STRING ============ */
// Se acessar consulta.html?protocolo=QMD-2026-XXX, já preenche e consulta
const urlParams = new URLSearchParams(window.location.search);
const prefill = urlParams.get("protocolo");
if(prefill){
  protocolInput.value = prefill.toUpperCase();
  setTimeout(() => searchForm.dispatchEvent(new Event("submit")), 400);
}
