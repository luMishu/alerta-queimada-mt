lucide.createIcons();
const htmlEl = document.documentElement;
const toast = document.getElementById("toast");
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");
const loginErrorBanner = document.getElementById("loginErrorBanner");
const loginErrorText = document.getElementById("loginErrorText");
const inactiveModal = document.getElementById("inactiveModal");
const sessionEndedBanner = document.getElementById("sessionEndedBanner");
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

/* ========== JÁ ESTÁ LOGADO? ========== */
(function redirectIfAlreadyLoggedIn() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("motivo")) return;
  if (params.get("redirect") === "denuncia") return;
  const ULTIMO = Number(sessionStorage.getItem("aq_redirect_ts") || 0);
  const VOLTAS = Number(sessionStorage.getItem("aq_redirect_n") || 0);
  if (Date.now() - ULTIMO < 3000) {
    if (VOLTAS >= 2) {
      console.warn("[login] loop de redirecionamento detectado — sessão limpa.");
      ["user", "operador", "admin"].forEach((k) => localStorage.removeItem(k));
      sessionStorage.removeItem("aq_redirect_ts");
      sessionStorage.removeItem("aq_redirect_n");
      return;
    }
    sessionStorage.setItem("aq_redirect_n", String(VOLTAS + 1));
  } else {
    sessionStorage.setItem("aq_redirect_n", "0");
  }
  const admin = JSON.parse(localStorage.getItem("admin") || "null");
  const operador = JSON.parse(localStorage.getItem("operador") || "null");
  const usuario = JSON.parse(localStorage.getItem("user") || "null");
  let destino = null;
  if (admin) destino = "painel-admin.html";
  else if (operador) destino = "painel-bombeiro.html";
  else if (usuario) destino = "minhas-denuncias.html";
  if (!destino) return;
  if (window.location.pathname.endsWith(destino)) return;
  sessionStorage.setItem("aq_redirect_ts", String(Date.now()));
  window.location.href = destino;
})();

/* ========== TRATA ?motivo=... ========== */
(function handleMotivo() {
  const params = new URLSearchParams(window.location.search);
  const motivo = params.get("motivo");
  if (!motivo) return;
  const titleEl = document.getElementById("sessionEndedTitle");
  const msgEl = document.getElementById("sessionEndedMsg");
  if (motivo === "desativado") {
    titleEl.textContent = "Sua sessão foi encerrada";
    msgEl.textContent =
      "Sua conta foi desativada por um administrador. Contate o suporte para reativá-la.";
  } else if (motivo === "expirado") {
    titleEl.textContent = "Sessão expirada";
    msgEl.textContent = "Sua sessão ficou inativa por muito tempo. Entre novamente para continuar.";
  } else if (motivo === "removido") {
    titleEl.textContent = "Conta removida";
    msgEl.textContent =
      "Sua conta foi removida do sistema. Contate o suporte para mais informações.";
  } else if (motivo === "senha-recuperada") {
    titleEl.textContent = "Senha alterada com sucesso";
    msgEl.textContent =
      "Use sua nova senha para entrar. Se não foi você, contate o suporte imediatamente.";
  } else if (motivo === "acompanhar") {
    titleEl.textContent = "Entre para acompanhar sua denúncia";
    msgEl.textContent =
      "Seus dados foram salvos. Faça login e você voltará direto para o formulário, com tudo preenchido.";
    sessionEndedBanner.classList.add("visible");
    lucide.createIcons();
    const novoParams = new URLSearchParams();
    const redirect = params.get("redirect");
    if (redirect) novoParams.set("redirect", redirect);
    window.history.replaceState(
      {},
      "",
      "entrar.html" + (novoParams.toString() ? "?" + novoParams.toString() : ""),
    );
    return;
  } else {
    titleEl.textContent = "Sua sessão foi encerrada";
    msgEl.textContent = "Entre novamente para continuar.";
  }
  sessionEndedBanner.classList.add("visible");
  lucide.createIcons();
  const novoParams = new URLSearchParams();
  const redirect = params.get("redirect");
  if (redirect) novoParams.set("redirect", redirect);
  window.history.replaceState(
    {},
    "",
    "entrar.html" + (novoParams.toString() ? "?" + novoParams.toString() : ""),
  );
})();
document.getElementById("bannerClose").addEventListener("click", () => {
  sessionEndedBanner.classList.remove("visible");
});

/* ========== TABS ========== */
const tabs = document.querySelectorAll(".auth-tab");
const forms = {
  login: document.getElementById("loginForm"),
  signup: document.getElementById("signupForm"),
};
function switchTab(tabName) {
  tabs.forEach((t) => t.classList.toggle("active", t.dataset.tab === tabName));
  Object.entries(forms).forEach(([nomeLocal, el]) =>
    el.classList.toggle("active", nomeLocal === tabName),
  );
  if (tabName === "login") {
    authTitle.textContent = "Bem-vindo de volta";
    authSubtitle.textContent = "Entre para acompanhar suas denúncias.";
  } else {
    authTitle.textContent = "Criar conta gratuita";
    authSubtitle.textContent = "Leva menos de 1 minuto. Você poderá acompanhar suas denúncias.";
  }
  loginErrorBanner.classList.remove("visible");
  if (tabName === "signup" && typeof goToStep === "function") goToStep(1);
}
tabs.forEach((t) => t.addEventListener("click", () => switchTab(t.dataset.tab)));
document.getElementById("switchToLogin")?.addEventListener("click", (e) => {
  e.preventDefault();
  switchTab("login");
});

/* ========== TOGGLE SENHA ========== */
document.querySelectorAll(".toggle-pass").forEach((btn) => {
  btn.addEventListener("click", () => {
    const campo = document.getElementById(btn.dataset.target);
    const isPass = campo.type === "password";
    campo.type = isPass ? "text" : "password";
    const oldIcon = btn.querySelector("i, svg");
    if (oldIcon) oldIcon.remove();
    const newIcon = document.createElement("i");
    newIcon.setAttribute("data-lucide", isPass ? "eye-off" : "eye");
    btn.appendChild(newIcon);
    lucide.createIcons();
  });
});

/* ========== VALIDAÇÃO ========== */
function markError(campoAtual) {
  campoAtual.classList.add("error");
}
function clearError(campoAtual) {
  campoAtual.classList.remove("error");
}
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
document.querySelectorAll(".field input, .field select").forEach((campo) => {
  campo.addEventListener("input", () => {
    clearError(campo.closest(".field"));
    loginErrorBanner.classList.remove("visible");
  });
});
document.getElementById("signupTerms").addEventListener("change", () => {
  const err = document.getElementById("signupTermsError");
  if (err) err.style.display = "none";
});

/* ========== DEMONSTRAÇÃO USUÁRIOS ========== */
function ensureInternalUsers() {
  let internalUsers = JSON.parse(localStorage.getItem("internal_users") || "null");
  if (!internalUsers) {
    internalUsers = [
      {
        id: "u1",
        nome: "Sgt. Oliveira",
        email: "oliveira@bombeiros.mt.gov.br",
        perfil: "bombeiro",
        ativo: true,
        criadoEm: Date.now() - 1000 * 60 * 60 * 24 * 30,
      },
      {
        id: "u2",
        nome: "Cb. Souza",
        email: "souza@bombeiros.mt.gov.br",
        perfil: "bombeiro",
        ativo: true,
        criadoEm: Date.now() - 1000 * 60 * 60 * 24 * 20,
      },
      {
        id: "u3",
        nome: "Ten. Martins",
        email: "martins@bombeiros.mt.gov.br",
        perfil: "bombeiro",
        ativo: true,
        criadoEm: Date.now() - 1000 * 60 * 60 * 24 * 15,
      },
      {
        id: "u4",
        nome: "Administrador",
        email: "admin@alertaqueimada.mt.gov.br",
        perfil: "admin",
        ativo: true,
        criadoEm: Date.now() - 1000 * 60 * 60 * 24 * 60,
      },
    ];
    localStorage.setItem("internal_users", JSON.stringify(internalUsers));
  }
  return internalUsers;
}
function findUserByEmail(email) {
  const normalized = email.trim().toLowerCase();
  const citizens = JSON.parse(localStorage.getItem("users") || "[]");
  const citizen = citizens.find((u) => (u.email || "").toLowerCase() === normalized);
  if (citizen) {
    return {
      ...citizen,
      perfil: citizen.perfil || "cidadao",
      _scope: "citizen",
    };
  }
  const internalUsers = ensureInternalUsers();
  const internal = internalUsers.find((u) => (u.email || "").toLowerCase() === normalized);
  if (internal) {
    return {
      ...internal,
      _scope: "internal",
    };
  }
  return null;
}

/* ========== LOGIN ========== */
document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  loginErrorBanner.classList.remove("visible");
  let ok = true;
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPass").value;
  const emailField = document.getElementById("loginEmailField");
  const passField = document.getElementById("loginPassField");
  if (!emailRegex.test(email)) {
    markError(emailField);
    ok = false;
  } else clearError(emailField);
  if (pass.length < 6) {
    markError(passField);
    ok = false;
  } else clearError(passField);
  if (!ok) {
    showToast("Verifique os campos destacados.");
    return;
  }
  const usuario = findUserByEmail(email);
  if (!usuario) {
    loginErrorText.innerHTML =
      "E-mail não cadastrado. Verifique ou <a href='#' style='color:var(--orange);font-weight:700' onclick='event.preventDefault(); document.querySelector(\"[data-tab=signup]\").click();'>crie uma conta</a>.";
    loginErrorBanner.classList.add("visible");
    showToast("E-mail não cadastrado.");
    return;
  }
  if (usuario.ativo === false) {
    openInactiveModal(usuario);
    return;
  }
  if (!AQ.checkSenha(usuario, pass)) {
    loginErrorText.textContent = "Senha incorreta. Tente novamente.";
    loginErrorBanner.classList.add("visible");
    markError(passField);
    showToast("Senha incorreta.");
    return;
  }
  if (usuario.perfil === "admin") {
    localStorage.setItem("admin", JSON.stringify(usuario));
    localStorage.removeItem("user");
    localStorage.removeItem("operador");
  } else if (usuario.perfil === "bombeiro") {
    localStorage.setItem("operador", JSON.stringify(usuario));
    localStorage.removeItem("user");
    localStorage.removeItem("admin");
  } else {
    localStorage.setItem("user", JSON.stringify(usuario));
    localStorage.removeItem("admin");
    localStorage.removeItem("operador");
  }
  AQ.log(email, "Login realizado", "Acesso ao sistema: " + usuario.perfil);
  showToast("Login realizado com sucesso!");
  setTimeout(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("redirect") === "denuncia") {
      window.location.href = "denuncia.html";
      return;
    }
    if (usuario.perfil === "admin") window.location.href = "painel-admin.html";
    else if (usuario.perfil === "bombeiro") window.location.href = "painel-bombeiro.html";
    else window.location.href = "minhas-denuncias.html";
  }, 700);
});

/* ========== MODAL INATIVO ========== */
function openInactiveModal(usuario) {
  const titulo = inactiveModal.querySelector(".modal-title");
  const msg = inactiveModal.querySelector(".modal-msg");
  titulo.textContent = "Conta desativada";
  msg.innerHTML = `A conta <strong>${AQ.esc(usuario.email)}</strong> foi desativada por um administrador. Entre em contato com o suporte para reativá-la.`;
  inactiveModal.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}
function closeInactiveModal() {
  inactiveModal.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("inactiveClose").addEventListener("click", closeInactiveModal);
inactiveModal.addEventListener("click", (e) => {
  if (e.target === inactiveModal) closeInactiveModal();
});

/* ========== CADASTRO (3 ETAPAS) ========== */

/* UF + cidades dinâmicas */
(function fillUFs() {
  const sel = document.getElementById("signupUf");
  AQ.preencherUF(sel, {
    defaultUF: "MT",
  });

  /* Liga a lista de cidades ao campo (se js/municipios.js estiver carregado) */
  const inputCidade = document.getElementById("signupCity");
  if (inputCidade && typeof AQ.prefillCidades === "function") {
    AQ.prefillCidades(sel, inputCidade);
  }
})();

/* Máscaras */
AQ.bindMask(document.getElementById("signupCpf"), AQ.maskCPF);
AQ.bindMask(document.getElementById("signupBirth"), AQ.maskDate);
AQ.bindMask(document.getElementById("signupPhone"), AQ.maskPhone);
AQ.bindMask(document.getElementById("signupCep"), AQ.maskCEP);

/* Força da senha */
const passInput = document.getElementById("signupPass");
const strengthEl = document.getElementById("signupStrength");
passInput.addEventListener("input", () => {
  const r = AQ.passwordStrength(passInput.value);
  strengthEl.className = "strength " + r.cls;
  strengthEl.querySelector(".lbl").textContent = passInput.value
    ? r.label
    : "Combine letras maiúsculas, números e símbolos";
});

/* ========== ESCOLHA DO MÉTODO DE VERIFICAÇÃO ========== */
let metodoVerificacao = "email"; // "email" | "sms"

document.querySelectorAll("#verifyMethodGroup .verify-option").forEach((opt) => {
  opt.addEventListener("click", () => {
    const valor = opt.dataset.value;

    /* Se escolher SMS sem ter telefone, bloqueia e avisa */
    if (valor === "sms") {
      const tel = document.getElementById("signupPhone").value.trim();
      if (!AQ.isValidPhone(tel)) {
        document.getElementById("verifySmsWarning").style.display = "flex";
        showToast("Informe um celular válido antes de escolher SMS.");
        return;
      }
    }
    document.getElementById("verifySmsWarning").style.display = "none";
    document
      .querySelectorAll("#verifyMethodGroup .verify-option")
      .forEach((o) => o.classList.remove("active"));
    opt.classList.add("active");
    metodoVerificacao = valor;
    atualizarPhoneRequired();
  });
});
document.getElementById("goBackToPhone").addEventListener("click", () => {
  goToStep(1);
  document.getElementById("verifySmsWarning").style.display = "none";
  setTimeout(() => document.getElementById("signupPhone").focus(), 300);
});

/* Atualiza o asterisco do campo de telefone conforme o método */
function atualizarPhoneRequired() {
  const req = document.getElementById("phoneReq");
  const hint = document.getElementById("signupPhoneHint");
  const phoneLabel = document.getElementById("signupPhone");
  if (!req || !hint) return;
  if (metodoVerificacao === "sms") {
    req.style.display = "";
    phoneLabel.setAttribute("required", "required");
    hint.style.display = "none";
  } else {
    req.style.display = "none";
    phoneLabel.removeAttribute("required");
    hint.style.display = "flex";
    /* Limpa erro se tinha ficado */
    clearError(document.getElementById("signupPhoneField"));
  }
}
atualizarPhoneRequired();

/* ========== NAVEGAÇÃO ENTRE ETAPAS ========== */
const signupForm = document.getElementById("signupForm");
let etapaAtual = 1;
function goToStep(n) {
  signupForm
    .querySelectorAll(".step-pane")
    .forEach((p) => p.classList.toggle("active", p.dataset.step === String(n)));
  signupForm.querySelectorAll(".step-dot").forEach((d) => {
    const dn = Number(d.dataset.step);
    d.classList.toggle("active", dn === n);
    d.classList.toggle("done", dn < n);
  });
  signupForm.querySelectorAll(".step-line").forEach((line, i) => {
    line.classList.toggle("done", n > i + 1);
  });
  etapaAtual = n;
  document.querySelector(".auth-card").scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}
function setFieldMsg(fieldId, msg) {
  const campoAtual = document.getElementById(fieldId);
  const p = campoAtual && campoAtual.querySelector(".field-error-msg");
  if (p && msg) p.textContent = msg;
}

/* ========== VALIDAÇÃO ETAPA 1 ========== */
function validarEtapa1() {
  let ok = true;
  const nome = document.getElementById("signupName").value.trim();
  const cpf = document.getElementById("signupCpf").value;
  const nasc = document.getElementById("signupBirth").value;
  const tel = document.getElementById("signupPhone").value;
  const cep = document.getElementById("signupCep").value.trim();
  const cidade = document.getElementById("signupCity").value.trim();
  if (nome.split(/\s+/).filter(Boolean).length < 2) {
    setFieldMsg("signupNameField", "Informe seu nome e sobrenome.");
    markError(document.getElementById("signupNameField"));
    ok = false;
  } else clearError(document.getElementById("signupNameField"));
  if (!AQ.isValidCPF(cpf)) {
    setFieldMsg("signupCpfField", "CPF inválido. Confira os números.");
    markError(document.getElementById("signupCpfField"));
    ok = false;
  } else if (AQ.cpfEmUso(cpf)) {
    setFieldMsg("signupCpfField", "Este CPF já possui cadastro.");
    markError(document.getElementById("signupCpfField"));
    ok = false;
  } else clearError(document.getElementById("signupCpfField"));
  const nb = AQ.parseBirthDate(nasc);
  if (!nb.ok) {
    const motivos = {
      formato: "Use o formato dd/mm/aaaa.",
      inexistente: "Esta data não existe.",
      futuro: "A data não pode estar no futuro.",
      antiga: "Data de nascimento inválida.",
    };
    setFieldMsg("signupBirthField", motivos[nb.motivo] || "Data inválida.");
    markError(document.getElementById("signupBirthField"));
    ok = false;
  } else if (nb.idade < AQ.MIN_AGE) {
    setFieldMsg("signupBirthField", `É preciso ter ao menos ${AQ.MIN_AGE} anos para criar conta.`);
    markError(document.getElementById("signupBirthField"));
    ok = false;
  } else clearError(document.getElementById("signupBirthField"));

  /* Telefone: obrigatório SOMENTE se método for SMS */
  if (metodoVerificacao === "sms") {
    if (!AQ.isValidPhone(tel)) {
      setFieldMsg("signupPhoneField", "Informe um número com DDD.");
      markError(document.getElementById("signupPhoneField"));
      ok = false;
    } else if (telefoneEmUso(tel)) {
      setFieldMsg("signupPhoneField", "Este celular já possui cadastro.");
      markError(document.getElementById("signupPhoneField"));
      ok = false;
    } else clearError(document.getElementById("signupPhoneField"));
  } else {
    /* Opcional, mas se preenchido, valida formato e unicidade */
    if (tel && !AQ.isValidPhone(tel)) {
      setFieldMsg("signupPhoneField", "Número incompleto — ou deixe em branco.");
      markError(document.getElementById("signupPhoneField"));
      ok = false;
    } else if (tel && telefoneEmUso(tel)) {
      setFieldMsg("signupPhoneField", "Este celular já possui cadastro.");
      markError(document.getElementById("signupPhoneField"));
      ok = false;
    } else clearError(document.getElementById("signupPhoneField"));
  }
  if (
    cep &&
    (!AQ.isValidCEP(cep) || document.getElementById("signupCep").dataset.cepInvalid === "true")
  ) {
    markError(document.getElementById("signupCepField"));
    ok = false;
  } else clearError(document.getElementById("signupCepField"));
  if (
    !document.getElementById("signupUf").value ||
    !AQ.municipio(cidade, document.getElementById("signupUf").value)
  ) {
    markError(document.getElementById("signupCityField"));
    ok = false;
  } else clearError(document.getElementById("signupCityField"));
  return ok;
}

/* Verifica se telefone já existe em users ou internal_users */
function telefoneEmUso(tel) {
  const alvo = AQ.onlyDigits(tel);
  if (!alvo) return false;
  return ["users", "internal_users"].some((k) =>
    AQ.readList(k).some((u) => {
      const userTel = AQ.onlyDigits(u.telefone || u.telefoneValidadoNumero || "");
      return userTel && userTel === alvo;
    }),
  );
}
document.getElementById("signupNext").addEventListener("click", () => {
  if (!validarEtapa1()) {
    showToast("Verifique os campos destacados.");
    const primeiro = signupForm.querySelector(
      '.step-pane[data-step="1"] .field.error input, .step-pane[data-step="1"] .field.error select',
    );
    if (primeiro) primeiro.focus();
    return;
  }
  goToStep(2);
});
document.getElementById("signupBack").addEventListener("click", () => goToStep(1));

/* ========== VALIDAÇÃO ETAPA 2 ========== */
function validarEtapa2() {
  let ok = true;
  const email = document.getElementById("signupEmail").value.trim();
  const pass = document.getElementById("signupPass").value;
  const pass2 = document.getElementById("signupPass2").value;
  const terms = document.getElementById("signupTerms").checked;
  const emailField = document.getElementById("signupEmailField");
  const passField = document.getElementById("signupPassField");
  const pass2Field = document.getElementById("signupPass2Field");
  const termsError = document.getElementById("signupTermsError");
  if (!AQ.isValidEmail(email)) {
    markError(emailField);
    ok = false;
  } else clearError(emailField);
  if (pass.length < 8) {
    markError(passField);
    ok = false;
  } else clearError(passField);
  if (pass !== pass2 || !pass2) {
    markError(pass2Field);
    ok = false;
  } else clearError(pass2Field);
  if (!terms) {
    if (termsError) termsError.style.display = "block";
    ok = false;
  } else {
    if (termsError) termsError.style.display = "none";
  }
  if (!ok) return false;
  const existing = findUserByEmail(email);
  if (existing) {
    if (existing.ativo === false) {
      showToast("Este e-mail pertence a uma conta desativada.");
      openInactiveModal(existing);
      return false;
    }
    showToast("Este e-mail já está cadastrado. Faça login.");
    switchTab("login");
    document.getElementById("loginEmail").value = email;
    return false;
  }
  return true;
}

/* ========== ETAPA 3 — VERIFICAÇÃO (e-mail ou SMS) ========== */
const codeInput = document.getElementById("signupCode");
const codeField = document.getElementById("signupCodeField");
const codeErrMsg = document.getElementById("signupCodeError");
const smsTimerEl = document.getElementById("smsTimer");
const smsResend = document.getElementById("smsResend");
const verifyMockBox = document.getElementById("verifyMockBox");
const verifyMockCode = document.getElementById("verifyMockCode");
const verifyDestinoLabel = document.getElementById("verifyDestinoLabel");
let smsTicker = null;

/* Estado do código por e-mail */
let codigoEmail = "";
let expiraEmailEm = 0;
let tentativasEmail = 0;
let ultimoEnvioEmail = 0;
const CODIGO_TTL_MS = 5 * 60 * 1000;
const MAX_TENT_EMAIL = 3;
const COOLDOWN_EMAIL = 60 * 1000;
codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
  clearError(codeField);
});
function pintarStatusVerificacao() {
  const el = smsTimerEl;
  const resend = smsResend;
  if (!el) return;
  let restaMs, expirado, cooldownMs;
  if (metodoVerificacao === "email") {
    restaMs = Math.max(0, expiraEmailEm - Date.now());
    expirado = restaMs <= 0;
    cooldownMs = Math.max(0, COOLDOWN_EMAIL - (Date.now() - ultimoEnvioEmail));
  } else {
    const st = AQ.smsStatus();
    restaMs = st.restaMs;
    expirado = !st.ativo;
    cooldownMs = st.podeReenviarEmMs;
  }
  if (expirado) {
    el.innerHTML = '<i data-lucide="clock-alert"></i> Código expirado';
    el.classList.add("expirado");
  } else {
    el.innerHTML = '<i data-lucide="clock"></i> Expira em ' + fmtMMSS(restaMs);
    el.classList.remove("expirado");
  }
  if (cooldownMs > 0) {
    resend.disabled = true;
    resend.textContent = "Reenviar em " + Math.ceil(cooldownMs / 1000) + "s";
  } else {
    resend.disabled = false;
    resend.textContent = "Reenviar código";
  }
  if (window.lucide) lucide.createIcons();
}
function iniciarTicker() {
  clearInterval(smsTicker);
  pintarStatusVerificacao();
  smsTicker = setInterval(pintarStatusVerificacao, 1000);
}
function fmtMMSS(ms) {
  const totalRegistros = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalRegistros / 60);
  const s = totalRegistros % 60;
  return m + ":" + (s < 10 ? "0" : "") + s;
}
function mostrarMock(codigo) {
  if (!verifyMockBox) return;
  verifyMockCode.textContent = codigo || "------";
  verifyMockBox.style.display = "flex";
}

/* ---- Enviar código (roteia por método) ---- */
function enviarCodigo(reenvio) {
  if (metodoVerificacao === "email") {
    return enviarCodigoEmail(reenvio);
  } else {
    return enviarCodigoSMS(reenvio);
  }
}
function enviarCodigoEmail(reenvio) {
  const email = document.getElementById("signupEmail").value.trim();
  const agora = Date.now();
  if (!AQ.isValidEmail(email)) {
    showToast("Informe um e-mail válido.");
    goToStep(2);
    return false;
  }
  if (agora - ultimoEnvioEmail < COOLDOWN_EMAIL && reenvio) {
    const resta = Math.ceil((COOLDOWN_EMAIL - (agora - ultimoEnvioEmail)) / 1000);
    showToast(`Aguarde ${resta}s para pedir um novo código.`);
    return false;
  }

  /* ⚠️ DEMONSTRAÇÃO: gera local. Em produção, o back-end manda o e-mail. */
  codigoEmail = gerarCodigo6();
  expiraEmailEm = agora + CODIGO_TTL_MS;
  tentativasEmail = 0;
  ultimoEnvioEmail = agora;
  console.log(`[MOCK E-MAIL] Código para ${email}: ${codigoEmail} (válido por 5 min)`);
  mostrarMock(codigoEmail);
  verifyDestinoLabel.textContent = mascararEmail(email);
  iniciarTicker();
  return true;
}
function enviarCodigoSMS(reenvio) {
  const tel = document.getElementById("signupPhone").value.trim();
  if (!AQ.isValidPhone(tel)) {
    showToast("Informe um celular válido para verificar por SMS.");
    goToStep(1);
    return false;
  }
  const r = AQ.smsStart(tel);
  if (!r.ok) {
    if (r.erro === "cooldown") {
      pintarStatusVerificacao();
      showToast(r.mensagem);
    } else {
      markError(document.getElementById("signupPhoneField"));
      goToStep(1);
      showToast(r.mensagem);
    }
    return false;
  }
  verifyDestinoLabel.textContent = AQ.smsMascarar(tel);
  mostrarMock(r.codigoMock);
  iniciarTicker();
  return true;
}
document.getElementById("signupSendCode").addEventListener("click", () => {
  if (!validarEtapa1()) {
    goToStep(1);
    showToast("Revise os dados da etapa 1.");
    return;
  }
  if (!validarEtapa2()) {
    showToast("Verifique os campos destacados.");
    return;
  }

  /* Confere de novo se SMS foi escolhido sem telefone */
  if (metodoVerificacao === "sms") {
    const tel = document.getElementById("signupPhone").value.trim();
    if (!AQ.isValidPhone(tel)) {
      document.getElementById("verifySmsWarning").style.display = "flex";
      showToast("Cadastre um celular para verificar por SMS.");
      return;
    }
  }
  if (enviarCodigo(false)) {
    goToStep(3);
    codeInput.value = "";
    clearError(codeField);
    setTimeout(() => codeInput.focus(), 250);
    const via = metodoVerificacao === "email" ? "e-mail" : "SMS";
    showToast(`Código enviado por ${via}.`);
  }
});
smsResend.addEventListener("click", () => {
  if (enviarCodigo(true)) {
    showToast("Novo código enviado.");
  }
});
document.getElementById("signupBack2").addEventListener("click", () => {
  goToStep(2);
  clearInterval(smsTicker);
});

/* ---- Verificação do código ---- */
function verificarCodigo(digitado) {
  if (metodoVerificacao === "email") {
    return verificarCodigoEmail(digitado);
  } else {
    return verificarCodigoSMS(digitado);
  }
}
function verificarCodigoEmail(digitado) {
  if (!codigoEmail) {
    return {
      ok: false,
      erro: "sem_codigo",
      mensagem: "Peça um código antes de verificar.",
    };
  }
  if (Date.now() > expiraEmailEm) {
    codigoEmail = "";
    return {
      ok: false,
      erro: "expirado",
      mensagem: "O código expirou. Peça um novo.",
    };
  }
  if (tentativasEmail >= MAX_TENT_EMAIL) {
    return {
      ok: false,
      erro: "bloqueado",
      mensagem: "Muitas tentativas. Peça um novo código.",
    };
  }
  if (digitado.length !== 6) {
    return {
      ok: false,
      erro: "formato",
      mensagem: "Digite os 6 dígitos do código.",
    };
  }
  if (digitado !== codigoEmail) {
    tentativasEmail++;
    const restantes = MAX_TENT_EMAIL - tentativasEmail;
    if (restantes <= 0) {
      return {
        ok: false,
        erro: "bloqueado",
        mensagem: "Código incorreto. Limite atingido — peça um novo.",
      };
    }
    return {
      ok: false,
      erro: "incorreto",
      mensagem: `Código incorreto. Restam ${restantes} tentativa${restantes === 1 ? "" : "s"}.`,
    };
  }
  return {
    ok: true,
  };
}
function verificarCodigoSMS(digitado) {
  return AQ.smsVerify(digitado);
}

/* ========== ENVIO FINAL ========== */
signupForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (etapaAtual !== 3) return;
  if (!validarEtapa1()) {
    goToStep(1);
    showToast("Revise os dados da etapa 1.");
    return;
  }
  if (!validarEtapa2()) {
    goToStep(2);
    showToast("Revise os dados de acesso.");
    return;
  }

  /* 1) Verifica o código */
  const digitado = codeInput.value.replace(/\D/g, "");
  const v = verificarCodigo(digitado);
  if (!v.ok) {
    codeErrMsg.textContent = v.mensagem;
    markError(codeField);
    showToast(v.mensagem);
    if (v.erro === "expirado" || v.erro === "bloqueado") {
      pintarStatusVerificacao();
    }
    return;
  }
  clearError(codeField);

  /* 2) Código OK → monta e salva o usuário */
  const nascimento = document.getElementById("signupBirth").value.trim();
  const telefone = document.getElementById("signupPhone").value.trim();
  const email = document.getElementById("signupEmail").value.trim();
  const pass = document.getElementById("signupPass").value;
  let newUser = {
    id: "c_" + Math.random().toString(36).slice(2, 10),
    nome: document.getElementById("signupName").value.trim(),
    email,
    cpf: document.getElementById("signupCpf").value.trim(),
    nascimento,
    idade: AQ.parseBirthDate(nascimento).idade,
    telefone: telefone || "",
    genero: document.getElementById("signupGender").value,
    endereco: {
      cep: document.getElementById("signupCep").value.trim(),
      logradouro: "",
      numero: "",
      complemento: "",
      bairro: "",
      cidade:
        AQ.municipio(
          document.getElementById("signupCity").value,
          document.getElementById("signupUf").value,
        )?.nome || "",
      codigoIbge:
        AQ.municipio(
          document.getElementById("signupCity").value,
          document.getElementById("signupUf").value,
        )?.id || null,
      uf: document.getElementById("signupUf").value,
    },
    avatarDataUrl: "",
    senhaHash: AQ.hashSenha(pass),
    notifEmail: document.getElementById("signupNotif").checked,
    notifSMS: metodoVerificacao === "sms",
    anonimoPadrao: false,
    perfil: "cidadao",
    ativo: true,
    metodoVerificacao: metodoVerificacao,
    emailValidado: metodoVerificacao === "email",
    telefoneValidado: metodoVerificacao === "sms",
    termosAceitosEm: Date.now(),
    criadoEm: Date.now(),
    createdAt: Date.now(),
  };
  if (metodoVerificacao === "email") {
    newUser.emailValidadoEm = Date.now();
  } else {
    newUser = AQ.marcarTelefoneValidado(newUser, telefone);
  }
  const storedUsers = JSON.parse(localStorage.getItem("users") || "[]");
  storedUsers.push(newUser);
  localStorage.setItem("users", JSON.stringify(storedUsers));
  localStorage.setItem("user", JSON.stringify(newUser));
  AQ.smsClear();
  clearInterval(smsTicker);
  AQ.log(
    email,
    "Cadastrou conta",
    `Novo cidadão cadastrado (verificação por ${metodoVerificacao === "email" ? "e-mail" : "SMS"})`,
  );
  showToast("Conta criada e verificada!");
  setTimeout(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("redirect") === "denuncia") {
      window.location.href = "denuncia.html";
    } else {
      window.location.href = "minhas-denuncias.html";
    }
  }, 900);
});

/* ========== UTILS ========== */
function gerarCodigo6() {
  let c = "";
  if (window.crypto && window.crypto.getRandomValues) {
    const buf = new Uint32Array(6);
    window.crypto.getRandomValues(buf);
    for (let i = 0; i < 6; i++) c += String(buf[i] % 10);
  } else {
    for (let i = 0; i < 6; i++) c += String(Math.floor(Math.random() * 10));
  }
  return c;
}
function mascararEmail(email) {
  if (!email) return "seu e-mail";
  const [nome, dominio] = String(email).split("@");
  if (!dominio) return email;
  const visivel = nome.slice(0, 2);
  return visivel + "•".repeat(Math.max(1, nome.length - 2)) + "@" + dominio;
}

/* ========== DEMO ========== */
document.querySelectorAll(".demo-item").forEach((itemAtual) => {
  itemAtual.addEventListener("click", () => {
    switchTab("login");
    document.getElementById("loginEmail").value = itemAtual.dataset.email;
    document.getElementById("loginPass").value = itemAtual.dataset.senha;
    loginErrorBanner.classList.remove("visible");
    document.getElementById("loginPassField").classList.remove("error");
    document.getElementById("loginEmailField").classList.remove("error");
    showToast("Credenciais preenchidas. Clique em Entrar.");
  });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && inactiveModal.classList.contains("open")) closeInactiveModal();
});
ensureInternalUsers();
