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


/* ============== OCORRÊNCIAS ============== */
let occStatusFilter = "";
const occViewFilter = document.getElementById("occViewFilter");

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
  renderOcc();
}

function renderOcc(){
  const body = document.getElementById("occBody");
  let arr = [...reports].sort((a,b) => b.criadaEm - a.criadaEm);
  if(occStatusFilter) arr = arr.filter(r => r.status === occStatusFilter);

  const totalRelatos = arr.length;
  const todosOsRelatos = occViewFilter.value === "todos";
  if (!todosOsRelatos) arr = AQ.operations.agruparRelatos(arr, gruposDeRelatos, reports);
  document.getElementById("occCount").textContent = todosOsRelatos
    ? `${totalRelatos} ${totalRelatos === 1 ? "relato" : "relatos"}`
    : `${arr.length} na lista · ${totalRelatos} relatos`;

  if(arr.length === 0){
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhuma ocorrência encontrada com esse filtro.</td></tr>`;
    AQ.operations.rotularTabela(body);
    return;
  }

  body.innerHTML = arr.map(r => {
    const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
    const principal = gruposDeRelatos.get(r.id);
    const vinculo = todosOsRelatos && principal
      ? (principal === r.id ? "Relato principal" : "Relato vinculado")
      : r.totalGrupo > 1 ? `${r.totalGrupo} relatos no grupo` : "";
    return `
      <tr>
        <td><span class="td-protocol">${AQ.esc(AQ.operations.codigoCurto(r))}</span>${vinculo ? `<span class="td-sub">${vinculo}</span>` : ""}</td>
        <td>${AQ.esc(r.endereco?.municipio) || "—"}</td>
        <td>${AQ.esc(TYPE_LABEL[r.tipo]) || "—"}</td>
        <td><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></td>
        <td><span class="td-sub">${fmtDate(r.criadaEm)}</span></td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-action="view-occ" data-id="${AQ.esc(r.id)}" title="Ver detalhes">
              <i data-lucide="eye"></i>
            </button>
          </div>
        </td>
      </tr>`;
  }).join("");
  AQ.operations.rotularTabela(body);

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
  const r = reports.find(x => x.id === protocol || x.protocolo === protocol);
  if(!r){ showToast("Ocorrência não encontrada."); return; }

  const st = STATUS_MAP[r.status] || STATUS_MAP.pendente;
  const historico = r.historico || [{ status:"pendente", data:r.criadaEm, nota:"Denúncia registrada." }];

  occModalProtocol.textContent = AQ.operations.codigoCurto(r);
  occModalBody.innerHTML = `
    <div class="info-grid">
      <div class="info-item"><div class="label">Status</div><div class="value"><span class="badge ${st.cls}"><i data-lucide="${st.icon}"></i>${st.label}</span></div></div>
      <div class="info-item"><div class="label">Tamanho do fogo</div><div class="value">${AQ.esc(SEV_LABEL[r.gravidade]) || "—"}</div></div>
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
      ${AQ.operations.detailsHtml(r)}
      ${r.contaVinculadaNome ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Conta vinculada após envio anônimo</div><div class="value">${AQ.esc(r.contaVinculadaNome)}${r.userEmail ? " · " + AQ.esc(r.userEmail) : ""}</div></div>` : !r.anonima && r.userEmail ? `<div class="info-item" style="grid-column:1/-1"><div class="label">Denunciante</div><div class="value">${AQ.esc(r.userEmail)}</div></div>` : `<div class="info-item" style="grid-column:1/-1"><div class="label">Denunciante</div><div class="value" style="color:var(--muted)">Anônima</div></div>`}
    </div>

    <div class="triagem-detalhe">
      <div data-triagem-atualizacao></div>
      <div class="triagem-detalhe-contexto" data-triagem-contexto></div>
    </div>
    <h4 class="triagem-historico-titulo">Histórico</h4>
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
  const contextoTriagem = occModalBody.querySelector('[data-triagem-contexto]');
  const atualizacaoTriagem = occModalBody.querySelector('[data-triagem-atualizacao]');
  AQ.operations.mountGrupo(contextoTriagem,r,openOccDetails,gruposDeRelatos,reports);
  AQ.operations.mountIndicios(contextoTriagem,r);
  const blocoRelacoes = AQ.operations.mountRelacoes(contextoTriagem,r,openOccDetails,async () => {
    await atualizarAgrupamentoDaLista();
    if (!document.getElementById("conteudo-seguranca").hidden) await carregarDenunciasSeguranca();
    if (occModalBody.contains(blocoRelacoes)) AQ.operations.mountGrupo(contextoTriagem,r,openOccDetails,gruposDeRelatos,reports);
  });
  AQ.operations.mountMedia(occModalBody,r,showToast);
  AQ.operations.mountEmails(occModalBody,r);
  AQ.operations.mountStatus(atualizacaoTriagem,r,async()=>{await atualizarPainel();closeOccModal();},showToast,gruposDeRelatos,reports);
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

occViewFilter.addEventListener("change", renderOcc);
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

function usuariosFiltrados(usuarios){
  let arr = [...usuarios].sort((a,b) => b.criadoEm - a.criadoEm);

  if(userPerfilFilter) arr = arr.filter(u => u.perfil === userPerfilFilter);
  if(userStatusFilter) arr = arr.filter(u => (userStatusFilter === "ativo" ? u.ativo : !u.ativo));

  return arr;
}

function renderUsers(){
  const body = document.getElementById("userBody");
  const arr = usuariosFiltrados(allUsers());
  const total = allUsers().length;
  const ativos = allUsers().filter(u => u.ativo).length;
  document.getElementById("userCount").textContent = `${total} usuário${total!==1?"s":""} · ${ativos} ativo${ativos!==1?"s":""}`;

  if(arr.length === 0){
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhum usuário encontrado com esse filtro.</td></tr>`;
    AQ.operations.rotularTabela(body);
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
  AQ.operations.rotularTabela(body);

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
  await atualizarPainel();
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
        renderUsers();
      }
    });
  }
}

/* ============== LOGS ============== */
const camposAuditoria = {
  status:"Situação", prioridade:"Prioridade", municipio:"Município", estado:"UF",
  nome:"Nome", papel:"Perfil", ativo:"Conta ativa", tipo_midia:"Tipo de mídia",
  resultado:"Resultado", confianca:"Confiança", ativa:"Atribuição ativa",
  encerrado_em:"Encerrada em", justificativa:"Justificativa", conta_vinculada:"Conta vinculada"
};
const valoresAuditoria = {
  status:{recebida:"Pendente", em_analise:"Em análise", validada:"Validada",
    encaminhada:"Em andamento", resolvida:"Concluída", rejeitada:"Inválida", arquivada:"Arquivada"},
  prioridade:{baixa:"Baixa", media:"Média", alta:"Alta", critica:"Crítica"},
  papel:{cidadao:"Cidadão", operador:"Bombeiro", administrador:"Administrador"}
};
function formatarValorAuditoria(campo, valor, registrado) {
  if (!registrado) return "Não registrado";
  if (valor === null || valor === "") return "Sem valor";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (campo === "encerrado_em") return fmtDate(valor);
  return valoresAuditoria[campo]?.[valor] ?? valor;
}

async function exibirDetalhesAuditoria(painel, id) {
  const aviso = painel.querySelector('[role="status"]');
  if (!painel.open || painel.dataset.carregado || painel.dataset.carregando) return;
  painel.dataset.carregando = "true";
  aviso.textContent = "Carregando alterações…";
  try {
    const alteracoes = await AQ.operations.detalhesAuditoria(id);
    if (!alteracoes.length) {
      aviso.textContent = "Nenhum valor anterior ou novo disponível para este registro.";
    } else {
      const lista = document.createElement("dl");
      lista.className = "auditoria-alteracoes";
      for (const {campo, anterior, novo, anterior_registrado, novo_registrado} of alteracoes) {
        const titulo = document.createElement("dt");
        const valores = document.createElement("dd");
        titulo.textContent = camposAuditoria[campo] || campo;
        valores.append(
          document.createTextNode("Antes: " + formatarValorAuditoria(campo, anterior, anterior_registrado)),
          document.createElement("br"),
          document.createTextNode("Depois: " + formatarValorAuditoria(campo, novo, novo_registrado))
        );
        lista.append(titulo, valores);
      }
      aviso.textContent = "";
      painel.append(lista);
    }
    painel.dataset.carregado = "true";
  } catch {
    aviso.textContent = "Não foi possível carregar as alterações. Feche e abra os detalhes para tentar novamente.";
  } finally {
    delete painel.dataset.carregando;
  }
}
function renderLogs(){
  const body = document.getElementById("logBody");
  const arr = [...logs].sort((a,b) => b.quando - a.quando).slice(0, 15);

  if(arr.length === 0){
    body.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:32px;color:var(--muted);font-weight:600">Nenhuma ação registrada ainda.</td></tr>`;
    AQ.operations.rotularTabela(body);
    return;
  }

  body.innerHTML = arr.map(l => `
    <tr>
      <td><span class="td-sub">${fmtDate(l.quando)}</span></td>
      <td>${AQ.esc(findUser(l.usuario)?.email || l.usuario)}</td>
      <td><span class="td-title">${AQ.esc(l.acao)}</span></td>
      <td>
        <span class="td-sub">${AQ.esc(l.detalhe) || "—"}</span>
        <details class="auditoria-detalhes">
          <summary>Ver alterações</summary>
          <p role="status"></p>
        </details>
      </td>
    </tr>`).join("");
  AQ.operations.rotularTabela(body);
  body.querySelectorAll(".auditoria-detalhes").forEach((painel, indice) => {
    painel.addEventListener("toggle", () => exibirDetalhesAuditoria(painel, arr[indice].id));
  });
}

/* ============== CHARTS ============== */


/* ============== MAPA DE CALOR ============== */
const MT_CENTER = { lat: -12.64, lng: -55.42 };
const MT_ZOOM = 6;


const SEV_WEIGHT = { "pequeno":0.5, "medio":1, "grande":1.6, "muito-grande":2.2 };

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
    map: currentMapView === "heat" ? heatMap : null, radius: 34, opacity:0.85
  });
  window.AQHeatmapLayer.bindTheme(heatMap, heatMapLayer);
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
        title:`${AQ.operations.codigoCurto(p.r)} — ${st.label}`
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

let scriptMapaAdmin;
function solicitarMapaAdmin() {
  if (heatMap || scriptMapaAdmin) return;
  if (window.google?.maps?.OverlayView) {
    initHeatMapAdmin();
    return;
  }
  const area = document.getElementById("heatmap");
  scriptMapaAdmin = document.createElement("script");
  scriptMapaAdmin.src = area.dataset.srcMapa;
  scriptMapaAdmin.async = true;
  window.carregarMapaOperacional = initHeatMapAdmin;
  scriptMapaAdmin.onerror = () => {
    scriptMapaAdmin.remove();
    scriptMapaAdmin = null;
    area.textContent = "Não foi possível carregar o mapa. Você pode consultar as ocorrências na tabela.";
  };
  document.head.append(scriptMapaAdmin);
}

/* ============== ESC ============== */
document.addEventListener("keydown", (e) => {
  if(e.key === "Escape"){
    if(occModalOverlay.classList.contains("open")) closeOccModal();
    if(userModalOverlay.classList.contains("open")) closeUserModal();
    if(confirmOverlay.classList.contains("open")) closeConfirm();
  }
});

/* ============== INIT ============== */
const botaoAtualizar = document.getElementById('gestaoRefresh');
const renderizarVisaoGeral = AQ.mountAdminOverview(() => atualizarPainel(true));
let carregandoPainel=false;
async function atualizarPainel(manual = false){
  if(carregandoPainel)return;carregandoPainel=true;botaoAtualizar.disabled=true;
  if (manual) AQ.feedbackAtualizacao(botaoAtualizar, 'carregando');
  try {
    const [occurrences, accounts, audit] = await Promise.allSettled([
      AQ.operations.list(), AQ.operations.users(), AQ.operations.logs(), carregarAgrupamentos()
    ]);
    if (occurrences.status === 'fulfilled') reports = occurrences.value;
    if (accounts.status === 'fulfilled') {
      citizens = accounts.value.filter(user => user.perfil === 'cidadao');
      internalUsers = accounts.value.filter(user => user.perfil !== 'cidadao');
      renderizarVisaoGeral(accounts.value, audit.status === 'fulfilled' ? audit.value : logs);
      document.getElementById('gestaoTerritoryError').textContent = '';
      renderUsers();
    } else {
      document.getElementById('gestaoTerritoryError').textContent = 'Não foi possível carregar os municípios dos cadastros. Atualize os dados e tente novamente.';
    }
    if (audit.status === 'fulfilled') logs = audit.value;
    renderOcc();renderLogs();updateHeatMapAdmin();
    const falha = [occurrences, accounts, audit].find(resultado => resultado.status === 'rejected');
    if (falha) showToast(falha.reason.message);
    if (manual) AQ.feedbackAtualizacao(botaoAtualizar, falha ? 'falha' : 'pronto');
  } catch (erro) {
    if (manual) AQ.feedbackAtualizacao(botaoAtualizar, 'falha');
    showToast(erro.message);
  } finally {
    carregandoPainel=false;botaoAtualizar.disabled=false;
  }
}
async function carregarDenunciasSeguranca() {
  const estado = document.getElementById("segurancaDenunciasEstado");
  const lista = document.getElementById("segurancaDenuncias");
  estado.textContent = "Consultando denúncias…";
  lista.replaceChildren();
  try {
    const {relatos: registros} = await AQ.operations.denunciasComIndicios();
    for (const registro of registros) {
      const sinais = sinaisParaRevisao(registro);
      const linha = document.createElement("li");
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "btn btn-outline btn-sm";
      const vinculadoAConta = registro.vinculado_a_conta ??
        (!registro.envio_anonimo || reports.some(relato => relato.id === registro.id && relato.anonima === false));
      const rotuloVinculo = vinculadoAConta ? "Vinculada a usuário" : "Envio anônimo";
      botao.textContent = [registro.municipio, fmtDate(registro.criado_em), rotuloVinculo, ...sinais].join(" · ");
      botao.onclick = async () => {
        if (!reports.some(item => item.protocolo === registro.protocolo)) await atualizarPainel();
        openOccDetails(registro.protocolo);
      };
      linha.append(botao);
      lista.append(linha);
    }
    estado.textContent = registros.length ? "Abra o detalhe para conferir os indícios." :
      "Nenhum indício nos relatos recentes analisados.";
  } catch {
    estado.textContent = "Não foi possível consultar as denúncias com indícios.";
  }
}

const botaoSeguranca = document.getElementById("atualizarSeguranca");
function linhaSeguranca(nome, falhas, horario) {
  const item = document.createElement("li");
  const conta = document.createElement("strong");
  conta.textContent = nome;
  const quantidade = document.createElement("span");
  quantidade.className = "seguranca-falhas";
  quantidade.textContent = `${falhas} tentativas incorretas`;
  item.append(conta, quantidade);
  if (horario) {
    const data = document.createElement("time");
    data.dateTime = horario;
    data.textContent = new Date(horario).toLocaleString("pt-BR", {
      dateStyle:"short",timeStyle:"short",timeZone:"America/Cuiaba"
    });
    item.append(data);
  }
  return item;
}

async function carregarSeguranca() {
  if (botaoSeguranca.disabled) return;
  const estado = document.getElementById("segurancaEstado");
  const resumo = document.getElementById("segurancaResumo");
  const lista = document.getElementById("segurancaContas");
  const estadoContas = document.getElementById("segurancaContasEstado");
  estadoContas.textContent = "Consultando contas…";
  botaoSeguranca.disabled = true;
  estado.textContent = "Consultando indicadores…";
  const consultaDenuncias = carregarDenunciasSeguranca();
  const estadoAlertas = document.getElementById("segurancaAlertasEstado");
  const listaAlertas = document.getElementById("segurancaAlertasLogin");
  estadoAlertas.textContent = "Consultando alertas…";
  const consultaAlertas = AQ.operations.alertasLogin().then(eventos => {
    listaAlertas.replaceChildren(...eventos.map(evento =>
      linhaSeguranca(evento.nome, evento.falhas, evento.criado_em)
    ));
    estadoAlertas.textContent = eventos.length ? "" : "Nenhum alerta no período.";
  }).catch(() => {
    listaAlertas.replaceChildren();
    estadoAlertas.textContent = "Não foi possível consultar os alertas de login.";
  });
  try {
    const dados = await AQ.operations.resumoSeguranca();
    const haVerificacoes = Number(dados.falhas_senha) + Number(dados.verificacoes_validas) > 0;
    const campos = {
      segurancaAcessos: dados.contas_com_login_recente,
      segurancaFalhas: dados.falhas_senha,
      segurancaValidas: dados.verificacoes_validas,
      segurancaMadrugada: dados.verificacoes_validas_madrugada,
      segurancaLoginBloqueado: dados.contas_com_login_bloqueado
    };
    for (const [id, valor] of Object.entries(campos)) {
      const indicadorSenha = !["segurancaAcessos", "segurancaLoginBloqueado"].includes(id);
      document.getElementById(id).textContent = valor == null || (indicadorSenha && !haVerificacoes)
        ? "—"
        : Number(valor).toLocaleString("pt-BR");
    }
    lista.replaceChildren(...dados.contas_em_atencao.map(conta =>
      linhaSeguranca(conta.nome, conta.falhas_recentes)
    ));
    estadoContas.textContent = dados.contas_em_atencao.length ? "" : "Nenhuma conta em atenção agora.";
    resumo.hidden = false;
    estado.textContent = !haVerificacoes
      ? "Sem dados de verificação de senha no período. As verificações são coletadas no login por senha do Alerta Queimada."
      : "Indicadores atualizados.";
  } catch {
    resumo.hidden = true;
    lista.replaceChildren();
    estadoContas.textContent = "Não foi possível consultar as contas em atenção.";
    estado.textContent = "Não foi possível consultar a segurança. Confira a configuração do ambiente e tente novamente.";
  } finally {
    await Promise.all([consultaDenuncias,consultaAlertas]);
    botaoSeguranca.disabled = false;
  }
}
botaoSeguranca.onclick = carregarSeguranca;

function sinaisParaRevisao(registro) {
  const sinais = [];
  if (registro.indicios.risco === "atencao_prioritaria") sinais.push("Atenção prioritária");
  if (registro.indicios.proximas) sinais.push("Possível mesma ocorrência");
  if (registro.indicios.volume_repetido) sinais.push("Volume elevado por conta");
  return sinais;
}

const relatoriosPorAba = {
  geral: { botao:"Exportar relatório" },
  operacao: {
    botao:"Exportar denúncias",
    titulo:"Relatório de denúncias",
    async ocorrencias() {
      const [registros, grupos] = await Promise.all([
        AQ.operations.list(),
        occViewFilter.value === "todos" ? null : AQ.operations.agrupamentos()
      ]);
      const filtrados = occStatusFilter ? registros.filter(r => r.status===occStatusFilter) : registros;
      return grupos ? AQ.operations.agruparRelatos(filtrados,grupos,registros) : filtrados;
    }
  },
  usuarios: {
    botao:"Exportar usuários",
    titulo:"Relatório de usuários",
    arquivo:"usuarios",
    filtros:[2,3],
    descricao:"Cadastros que correspondem aos filtros de perfil e situação da aba.",
    async carregar() {
      const usuarios = usuariosFiltrados(await AQ.operations.users());
      return [["Nome","E-mail","Perfil","Situação","Cadastro"],
        ...usuarios.map(u => [u.nome,u.email,PERFIL_LABEL[u.perfil],u.ativo?"Ativo":"Inativo",fmtDate(u.criadoEm)])];
    }
  },
  territorio: {
    botao:"Exportar território",
    titulo:"Relatório territorial",
    arquivo:"territorio",
    filtros:[1],
    descricao:"Total de cadastros por município e UF, conforme os filtros da aba.",
    async carregar() {
      const locais = renderizarVisaoGeral.recorteTerritorio(await AQ.operations.users());
      return [["Município","UF","Cadastros"],...locais.map(r => [r.city,r.uf,r.count])];
    }
  },
  auditoria: {
    botao:"Exportar auditoria",
    titulo:"Relatório de auditoria",
    arquivo:"auditoria",
    filtros:[2],
    descricao:"Filtre por data no horário de Cuiabá. Deixe as datas em branco para consultar todo o histórico.",
    porPeriodo:true,
    async carregar(periodo) {
      const [registros, usuarios] = await Promise.all([AQ.operations.logs(periodo),AQ.operations.users()]);
      const nomes = new Map(usuarios.map(u => [u.id,u.email]));
      return [["Data","Usuário","Ação","Detalhes"],...registros
        .map(l => [fmtDate(l.quando),nomes.get(l.usuario)||l.usuario,l.acao,l.detalhe])];
    }
  },
  seguranca: {
    botao:"Exportar segurança",
    titulo:"Relatório de segurança",
    arquivo:"seguranca",
    filtros:[0],
    descricao:"Indicadores das últimas 24 horas, bloqueios ativos, contas em atenção, alertas e denúncias para revisar.",
    async carregar() {
      const [resumo, alertas, triagem] = await Promise.all([
        AQ.operations.resumoSeguranca(),AQ.operations.alertasLogin(),AQ.operations.denunciasComIndicios()
      ]);
      const coleta = Number(resumo.falhas_senha)+Number(resumo.verificacoes_validas)>0;
      return [
        ["Categoria","Registro","Quantidade","Data","Detalhes"],
        ["Indicador","Contas com login recente",resumo.contas_com_login_recente],
        ["Indicador","Contas com login bloqueado agora",resumo.contas_com_login_bloqueado],
        ["Indicador","Senhas incorretas",coleta?resumo.falhas_senha:"Sem dados"],
        ["Indicador","Senhas verificadas",coleta?resumo.verificacoes_validas:"Sem dados"],
        ["Indicador","Senhas verificadas entre 0h e 5h",coleta?resumo.verificacoes_validas_madrugada:"Sem dados"],
        ...resumo.contas_em_atencao.map(c => ["Conta em atenção",c.nome,c.falhas_recentes]),
        ...alertas.map(a => ["Alerta de login",a.nome,a.falhas,fmtDate(a.criado_em)]),
        ...triagem.relatos.map(r => ["Denúncia para revisar",r.municipio,"",fmtDate(r.criado_em),sinaisParaRevisao(r).join(" · ")])
      ];
    }
  }
};
AQ.relatorioAdminAtual = () => {
  const id = document.querySelector('[data-admin-tab][aria-selected="true"]')?.dataset.adminTab;
  return relatoriosPorAba[id] || relatoriosPorAba.geral;
};

const tabs = [...document.querySelectorAll('[data-admin-tab]')];
function selecionarAba(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = 0;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }
  document.getElementById('exportBtn').textContent = AQ.relatorioAdminAtual().botao;
  if (selected.dataset.adminTab === 'seguranca') void carregarSeguranca();
  if (selected.dataset.adminTab === 'operacao') {
    solicitarMapaAdmin();
    requestAnimationFrame(() => {
      if (heatMap) google.maps.event.trigger(heatMap, 'resize');
      updateHeatMapAdmin();
    });
  }
}
for (const [index, tab] of tabs.entries()) {
  tab.onclick = () => selecionarAba(tab);
  tab.onkeydown = event => {
    const keys = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    selecionarAba(next);
    next.focus();
  };
}
function abrirSecao() {
  const section = { '#ocorrencias': 'operacao', '#usuarios': 'usuarios', '#logs': 'auditoria', '#territorio': 'territorio', '#conteudo-territorio': 'territorio' }[location.hash];
  const tab = tabs.find(item => item.dataset.adminTab === section);
  if (tab) selecionarAba(tab);
}
window.addEventListener('hashchange', abrirSecao);
abrirSecao();
await atualizarPainel();
setInterval(() => {
  if (document.hidden) return;
  void atualizarPainel();
  if (!document.getElementById("conteudo-seguranca").hidden) void carregarSeguranca();
}, 60000);

})();
