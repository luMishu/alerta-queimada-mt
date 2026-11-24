/* ==========================================================
   js/recuperar-senha.js — Alerta Queimada MT
   ----------------------------------------------------------
   Fluxo em 3 etapas:
     1) Identificar (e-mail OU telefone)
     2) Código de verificação (6 dígitos)
     3) Definir nova senha

   Proteções:
     - Por CONTA: 5 tentativas → bloqueio escalonado (1min/5min/15min/1h)
     - Por SESSÃO: 10 tentativas em 15min → bloqueio 15min
     - Por CÓDIGO: 3 tentativas → invalida o código

   ⚠️ DEMONSTRAÇÃO: e-mail e SMS são simulados. Quando houver back-end,
   troque só as funções `enviarCodigoEmail` e `verificarCodigoEmail`.
   ========================================================== */
lucide.createIcons();
const toast = document.getElementById("toast");
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

/* ========== MENU ========== */
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
menuBtn.addEventListener("click", () => {
  const o = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", o ? "true" : "false");
});
mainNav.querySelectorAll("a").forEach((a) =>
  a.addEventListener("click", () => {
    mainNav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
  }),
);
window.addEventListener("resize", () => {
  if (window.innerWidth > 800) mainNav.classList.remove("open");
});

/* ========== HELPERS ========== */
function markError(campoAtual) {
  campoAtual.classList.add("error");
}
function clearError(campoAtual) {
  campoAtual.classList.remove("error");
}
function setFieldMsg(fieldId, msg) {
  const campoAtual = document.getElementById(fieldId);
  const p = campoAtual && campoAtual.querySelector(".field-error-msg");
  if (p && msg) p.textContent = msg;
}

/* ========== ESTADO ========== */
const state = {
  metodo: "email",
  destino: "",
  usuario: null,
  scope: null,
  listaKey: null,
  codigoEmail: "",
  expiraEmailEm: 0,
  tentativasEmail: 0,
  verificado: false,
};
const CODIGO_TTL_MS = 5 * 60 * 1000;
const MAX_TENT_EMAIL = 3;
const COOLDOWN_EMAIL = 60 * 1000;
let ultimoEnvioEmail = 0;

/* ========== BLOQUEIO: checagens iniciais ========== */
/* Ao entrar, checa se a sessão já está bloqueada por força bruta */
(function checarBloqueioSessaoInicial() {
  const s = AQ.RateLimit.checkSession();
  if (s.bloqueado) {
    mostrarBloqueioSessao(s.restaMs);
  }
})();
function mostrarBloqueioSessao(restaMs) {
  const tempo = AQ.RateLimit.formatMs(restaMs);
  /* Esconde os 3 forms e mostra um aviso único */
  document.querySelectorAll(".auth-form").forEach((f) => f.classList.remove("active"));
  document.querySelectorAll("#recoverSteps .step-dot").forEach((d) => d.classList.remove("active"));
  const card = document.querySelector(".auth-card");
  /* Remove aviso antigo, se houver */
  const antigo = document.getElementById("bloqueioSessaoBox");
  if (antigo) antigo.remove();
  const box = document.createElement("div");
  box.id = "bloqueioSessaoBox";
  box.className = "error-banner visible";
  box.style.marginTop = "8px";
  box.innerHTML = `
    <i data-lucide="shield-alert"></i>
    <span>
      <strong>Muitas tentativas.</strong>
      Por segurança, bloqueamos temporariamente este navegador.
      Tente novamente em <strong>${tempo}</strong>.
    </span>`;
  card.appendChild(box);
  lucide.createIcons();

  /* Atualiza o contador regressivo a cada segundo */
  clearInterval(window._bloqSessTimer);
  window._bloqSessTimer = setInterval(() => {
    const st = AQ.RateLimit.checkSession();
    if (!st.bloqueado) {
      clearInterval(window._bloqSessTimer);
      box.remove();
      irParaEtapa(1);
      showToast("Você já pode tentar novamente.");
      return;
    }
    const t = AQ.RateLimit.formatMs(st.restaMs);
    box.querySelector("strong:last-of-type").textContent = t;
  }, 1000);
  document.getElementById("authTitle").textContent = "Acesso temporariamente bloqueado";
  document.getElementById("authSubtitle").textContent =
    "Detectamos muitas tentativas. Aguarde alguns minutos para tentar novamente.";
}

/* ========== BLOQUEIO POR CONTA ========== */
function checarBloqueioConta(identificador, fieldId) {
  const st = AQ.RateLimit.checkAccount(identificador);
  if (st.bloqueado) {
    const tempo = AQ.RateLimit.formatMs(st.restaMs);
    setFieldMsg(fieldId, `Esta conta está temporariamente bloqueada. Tente novamente em ${tempo}.`);
    markError(document.getElementById(fieldId));
    showToast(`Conta bloqueada. Aguarde ${tempo}.`);

    /* Agenda o desbloqueio */
    const alvo = document.getElementById(fieldId);
    const restaurarMsg = alvo.querySelector(".field-error-msg")?.textContent;
    setTimeout(() => {
      const st2 = AQ.RateLimit.checkAccount(identificador);
      if (!st2.bloqueado) {
        clearError(alvo);
        setFieldMsg(fieldId, "E-mail inválido ou não cadastrado.");
      }
    }, st.restaMs + 500);
    return true;
  }
  return false;
}

/* ========== BUSCA DE USUÁRIO ========== */
function acharUsuario({ email, telefone }) {
  const listas = [
    {
      key: "users",
      scope: "citizen",
    },
    {
      key: "internal_users",
      scope: "internal",
    },
  ];
  for (const { key: chave, scope } of listas) {
    const lista = AQ.readList(chave);
    const encontrado = lista.find((u) => {
      if (email) {
        return (u.email || "").toLowerCase() === email.toLowerCase();
      }
      if (telefone) {
        const alvo = AQ.onlyDigits(telefone);
        const userTel = AQ.onlyDigits(u.telefone || u.telefoneValidadoNumero || "");
        return userTel && userTel === alvo;
      }
      return false;
    });
    if (encontrado) {
      return {
        user: encontrado,
        scope,
        listaKey: chave,
      };
    }
  }
  return null;
}

/* ========== STEP 1 — IDENTIFICAR ========== */
document.querySelectorAll("#metodoGroup .verify-option").forEach((opt) => {
  opt.addEventListener("click", () => {
    document
      .querySelectorAll("#metodoGroup .verify-option")
      .forEach((o) => o.classList.remove("active"));
    opt.classList.add("active");
    state.metodo = opt.dataset.value;
    const emailField = document.getElementById("recEmailField");
    const phoneField = document.getElementById("recPhoneField");
    if (state.metodo === "email") {
      emailField.style.display = "";
      phoneField.style.display = "none";
    } else {
      emailField.style.display = "none";
      phoneField.style.display = "";
    }
    clearError(emailField);
    clearError(phoneField);

    /* Se trocar de método, limpa o campo oculto pra não levar dado antigo */
    if (state.metodo === "email") {
      document.getElementById("recPhone").value = "";
    } else {
      document.getElementById("recEmail").value = "";
    }
  });
});
AQ.bindMask(document.getElementById("recPhone"), AQ.maskPhone);
document.querySelectorAll("#stepIdentifyForm .field input").forEach((inp) => {
  inp.addEventListener("input", () => clearError(inp.closest(".field")));
});
document.getElementById("btnEnviarCodigo").addEventListener("click", () => {
  /* 1) Bloqueio por sessão */
  const s = AQ.RateLimit.checkSession();
  if (s.bloqueado) {
    mostrarBloqueioSessao(s.restaMs);
    return;
  }
  if (state.metodo === "email") enviarCodigoEmail();
  else enviarCodigoSMS();
});

/* ---- Método E-MAIL ---- */
function enviarCodigoEmail() {
  const email = document.getElementById("recEmail").value.trim();
  const campoAtual = document.getElementById("recEmailField");
  if (!AQ.isValidEmail(email)) {
    setFieldMsg("recEmailField", "Informe um e-mail válido.");
    markError(campoAtual);
    showToast("E-mail inválido.");
    return;
  }

  /* Bloqueio por conta? */
  if (checarBloqueioConta(email, "recEmailField")) return;

  /* Cooldown entre reenvios */
  const agora = Date.now();
  if (agora - ultimoEnvioEmail < COOLDOWN_EMAIL) {
    const resta = Math.ceil((COOLDOWN_EMAIL - (agora - ultimoEnvioEmail)) / 1000);
    showToast(`Aguarde ${resta}s para pedir um novo código.`);
    return;
  }

  /* Existe? */
  const achado = acharUsuario({
    email,
  });
  if (!achado) {
    setFieldMsg("recEmailField", "Não encontramos uma conta com este e-mail.");
    markError(campoAtual);
    showToast("E-mail não cadastrado.");
    return;
  }

  /* Gera código (mock) */
  const codigo = gerarCodigo6();
  state.codigoEmail = codigo;
  state.expiraEmailEm = agora + CODIGO_TTL_MS;
  state.tentativasEmail = 0;
  state.destino = email;
  state.usuario = achado.user;
  state.scope = achado.scope;
  state.listaKey = achado.listaKey;
  state.verificado = false;
  ultimoEnvioEmail = agora;
  console.log(`[MOCK E-MAIL] Código para ${email}: ${codigo} (válido por 5 min)`);
  mostrarMock(codigo);
  document.getElementById("codeDestinoLabel").textContent = mascararEmail(email);
  irParaEtapa(2);
  iniciarTimerRecuperacao();
  showToast("Código enviado para " + mascararEmail(email));
}

/* ---- Método SMS ---- */
function enviarCodigoSMS() {
  const tel = document.getElementById("recPhone").value.trim();
  const campoAtual = document.getElementById("recPhoneField");
  if (!AQ.isValidPhone(tel)) {
    setFieldMsg("recPhoneField", "Informe um celular com DDD.");
    markError(campoAtual);
    showToast("Celular inválido.");
    return;
  }

  /* Bloqueio por conta? */
  if (checarBloqueioConta(tel, "recPhoneField")) return;

  /* Existe? */
  const achado = acharUsuario({
    telefone: tel,
  });
  if (!achado) {
    setFieldMsg("recPhoneField", "Não encontramos uma conta com este celular.");
    markError(campoAtual);
    showToast("Celular não cadastrado.");
    return;
  }

  /* Reaproveita js/verificacao-sms.js */
  const r = AQ.smsStart(tel);
  if (!r.ok) {
    showToast(r.mensagem || "Não foi possível enviar o SMS.");
    return;
  }
  state.destino = tel;
  state.usuario = achado.user;
  state.scope = achado.scope;
  state.listaKey = achado.listaKey;
  state.verificado = false;
  document.getElementById("codeDestinoLabel").textContent = AQ.smsMascarar(tel);
  mostrarMock(r.codigoMock);
  irParaEtapa(2);
  iniciarTimerRecuperacao();
  showToast("Código enviado para " + AQ.smsMascarar(tel));
}

/* ========== STEP 2 — CÓDIGO ========== */
const codeInput = document.getElementById("recCode");
codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
  clearError(document.getElementById("recCodeField"));
});
document.getElementById("btnVoltarIdent").addEventListener("click", () => {
  irParaEtapa(1);
  pararTimerRecuperacao();
});
document.getElementById("btnVerificarCodigo").addEventListener("click", () => {
  const s = AQ.RateLimit.checkSession();
  if (s.bloqueado) {
    mostrarBloqueioSessao(s.restaMs);
    return;
  }
  if (state.metodo === "email") verificarCodigoEmail();
  else verificarCodigoSMS();
});
function verificarCodigoEmail() {
  const digitado = codeInput.value.replace(/\D/g, "");
  const campoAtual = document.getElementById("recCodeField");
  const errEl = document.getElementById("recCodeError");
  if (!state.codigoEmail) {
    errEl.textContent = "Peça um código antes de verificar.";
    markError(campoAtual);
    showToast(errEl.textContent);
    return;
  }
  if (Date.now() > state.expiraEmailEm) {
    state.codigoEmail = "";
    errEl.textContent = "O código expirou. Peça um novo.";
    markError(campoAtual);
    showToast(errEl.textContent);
    return;
  }
  if (state.tentativasEmail >= MAX_TENT_EMAIL) {
    errEl.textContent = "Muitas tentativas. Peça um novo código.";
    markError(campoAtual);
    showToast(errEl.textContent);
    return;
  }
  if (digitado.length !== 6) {
    errEl.textContent = "Digite os 6 dígitos do código.";
    markError(campoAtual);
    showToast(errEl.textContent);
    return;
  }
  if (digitado !== state.codigoEmail) {
    /* ❌ Código errado — registra em 2 camadas */
    state.tentativasEmail++;
    const rlConta = AQ.RateLimit.registerFail(state.destino);
    const rlSess = AQ.RateLimit.registerSessionFail();

    /* Se a conta foi bloqueada, mensagem específica */
    if (rlConta.bloqueado) {
      const tempo = AQ.RateLimit.formatMs(rlConta.restaMs);
      errEl.textContent = `Conta bloqueada temporariamente. Aguarde ${tempo}.`;
      markError(campoAtual);
      showToast(`Conta bloqueada por ${tempo}.`);
      /* Volta pra etapa 1 para o usuário ver o bloqueio no campo certo */
      setTimeout(() => {
        irParaEtapa(1);
        checarBloqueioConta(
          state.destino,
          state.metodo === "email" ? "recEmailField" : "recPhoneField",
        );
      }, 1500);
      return;
    }

    /* Se a sessão foi bloqueada */
    if (rlSess.bloqueado) {
      mostrarBloqueioSessao(rlSess.restaMs);
      return;
    }

    /* Só tentativa errada comum */
    const restantes = MAX_TENT_EMAIL - state.tentativasEmail;
    errEl.textContent =
      restantes > 0
        ? `Código incorreto. Restam ${restantes} tentativa${restantes === 1 ? "" : "s"}.`
        : "Código incorreto. Limite atingido — peça um novo.";
    markError(campoAtual);
    showToast(errEl.textContent);
    return;
  }

  /* ✅ OK */
  clearError(campoAtual);
  state.verificado = true;
  /* Sucesso limpa o contador de falhas da conta (o usuário provou que é dele) */
  AQ.RateLimit.resetAccount(state.destino);
  irParaEtapa(3);
  pararTimerRecuperacao();
  showToast("Código verificado! Crie sua nova senha.");
  setTimeout(() => document.getElementById("recNewPass").focus(), 250);
}
function verificarCodigoSMS() {
  const digitado = codeInput.value;
  const campoAtual = document.getElementById("recCodeField");
  const errEl = document.getElementById("recCodeError");
  const v = AQ.smsVerify(digitado);
  if (!v.ok) {
    /* ❌ Erro no sms-verify → registra também nas camadas extras */
    const rlConta = AQ.RateLimit.registerFail(state.destino);
    const rlSess = AQ.RateLimit.registerSessionFail();
    if (rlConta.bloqueado) {
      const tempo = AQ.RateLimit.formatMs(rlConta.restaMs);
      errEl.textContent = `Conta bloqueada temporariamente. Aguarde ${tempo}.`;
      markError(campoAtual);
      showToast(`Conta bloqueada por ${tempo}.`);
      setTimeout(() => {
        irParaEtapa(1);
        checarBloqueioConta(state.destino, "recPhoneField");
      }, 1500);
      return;
    }
    if (rlSess.bloqueado) {
      mostrarBloqueioSessao(rlSess.restaMs);
      return;
    }
    errEl.textContent = v.mensagem;
    markError(campoAtual);
    showToast(v.mensagem);
    return;
  }
  clearError(campoAtual);
  state.verificado = true;
  AQ.RateLimit.resetAccount(state.destino);
  irParaEtapa(3);
  pararTimerRecuperacao();
  showToast("Código verificado! Crie sua nova senha.");
  setTimeout(() => document.getElementById("recNewPass").focus(), 250);
}
document.getElementById("recResend").addEventListener("click", () => {
  const s = AQ.RateLimit.checkSession();
  if (s.bloqueado) {
    mostrarBloqueioSessao(s.restaMs);
    return;
  }
  if (state.metodo === "email") {
    enviarCodigoEmail();
  } else {
    const r = AQ.smsStart(state.destino);
    if (!r.ok) {
      showToast(r.mensagem || "Aguarde para reenviar.");
      return;
    }
    mostrarMock(r.codigoMock);
    iniciarTimerRecuperacao();
    showToast("Novo código enviado.");
  }
});

/* ========== STEP 3 — NOVA SENHA ========== */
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
const novaPass = document.getElementById("recNewPass");
const strengthEl = document.getElementById("recStrength");
novaPass.addEventListener("input", () => {
  const r = AQ.passwordStrength(novaPass.value);
  strengthEl.className = "strength " + r.cls;
  strengthEl.querySelector(".lbl").textContent = novaPass.value
    ? r.label
    : "Combine letras maiúsculas, números e símbolos";
});
[novaPass, document.getElementById("recNewPass2")].forEach((inp) => {
  inp.addEventListener("input", () => clearError(inp.closest(".field")));
});
document.getElementById("btnVoltarCodigo").addEventListener("click", () => {
  irParaEtapa(2);
  iniciarTimerRecuperacao();
});
document.getElementById("stepNewPassForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!state.verificado) {
    showToast("Você precisa verificar o código antes.");
    irParaEtapa(2);
    return;
  }
  if (!state.usuario || !state.listaKey) {
    showToast("Sessão de recuperação inválida. Recomece o processo.");
    irParaEtapa(1);
    return;
  }
  const pass1 = document.getElementById("recNewPass").value;
  const pass2 = document.getElementById("recNewPass2").value;
  const f1 = document.getElementById("recNewPassField");
  const f2 = document.getElementById("recNewPass2Field");
  let ok = true;
  if (pass1.length < 8) {
    markError(f1);
    ok = false;
  } else clearError(f1);
  if (pass1 !== pass2 || !pass2) {
    markError(f2);
    ok = false;
  } else clearError(f2);
  if (!ok) {
    showToast("Verifique os campos destacados.");
    return;
  }
  const lista = AQ.readList(state.listaKey);
  const idx = lista.findIndex((u) => {
    if (u.id && state.usuario.id) return u.id === state.usuario.id;
    return (u.email || "").toLowerCase() === (state.usuario.email || "").toLowerCase();
  });
  if (idx < 0) {
    showToast("Não conseguimos atualizar sua senha. Tente novamente.");
    return;
  }
  lista[idx] = Object.assign({}, lista[idx], {
    senhaHash: AQ.hashSenha(pass1),
    senhaAtualizadaEm: Date.now(),
    recuperadaEm: Date.now(),
  });
  AQ.saveList(state.listaKey, lista);
  ["user", "operador", "admin"].forEach((perfil) => {
    const sess = JSON.parse(localStorage.getItem(perfil) || "null");
    if (
      sess &&
      ((sess.id && sess.id === state.usuario.id) ||
        (sess.email || "").toLowerCase() === (state.usuario.email || "").toLowerCase())
    ) {
      localStorage.setItem(perfil, JSON.stringify(Object.assign({}, sess, lista[idx])));
    }
  });
  AQ.log(
    state.usuario.email,
    "Recuperou senha",
    `Recuperação via ${state.metodo === "email" ? "e-mail" : "SMS"}`,
  );
  AQ.smsClear();
  AQ.RateLimit.resetAccount(state.destino);
  AQ.RateLimit.clearSession();
  pararTimerRecuperacao();
  showToast("Senha alterada com sucesso! Redirecionando...");
  setTimeout(() => {
    window.location.href = "entrar.html?motivo=senha-recuperada";
  }, 1200);
});

/* ========== NAVEGAÇÃO ========== */
function irParaEtapa(n) {
  /* Se a sessão está bloqueada, não deixa navegar */
  const s = AQ.RateLimit.checkSession();
  if (s.bloqueado) {
    mostrarBloqueioSessao(s.restaMs);
    return;
  }
  const forms = {
    1: document.getElementById("stepIdentifyForm"),
    2: document.getElementById("stepCodeForm"),
    3: document.getElementById("stepNewPassForm"),
  };
  Object.entries(forms).forEach(([k, el]) => el.classList.toggle("active", Number(k) === n));
  document.querySelectorAll("#recoverSteps .step-dot").forEach((d) => {
    const dn = Number(d.dataset.step);
    d.classList.toggle("active", dn === n);
    d.classList.toggle("done", dn < n);
  });
  document.querySelectorAll("#recoverSteps .step-line").forEach((line, i) => {
    line.classList.toggle("done", n > i + 1);
  });
  const titles = {
    1: [
      "Recuperar senha",
      "Informe seu e-mail ou celular cadastrado para receber um código de verificação.",
    ],
    2: ["Digite o código", "Enviamos um código de 6 dígitos. Ele expira em 5 minutos."],
    3: ["Criar nova senha", "Escolha uma senha forte para proteger sua conta."],
  };
  document.getElementById("authTitle").textContent = titles[n][0];
  document.getElementById("authSubtitle").textContent = titles[n][1];
  document.querySelector(".auth-card").scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

/* ========== DEMONSTRAÇÃO ========== */
function mostrarMock(codigo) {
  const box = document.getElementById("recoverMockBox");
  const el = document.getElementById("recoverMockCode");
  if (!box || !el) return;
  el.textContent = codigo || "------";
  box.style.display = "flex";
}

/* ========== TIMER ========== */
let timerInterval = null;
function pintarTimer() {
  const el = document.getElementById("recTimer");
  const resend = document.getElementById("recResend");
  if (!el) return;
  let restaMs, expirado, cooldownMs;
  if (state.metodo === "email") {
    restaMs = Math.max(0, state.expiraEmailEm - Date.now());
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
function iniciarTimerRecuperacao() {
  pararTimerRecuperacao();
  pintarTimer();
  timerInterval = setInterval(pintarTimer, 1000);
}
function pararTimerRecuperacao() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}
function fmtMMSS(ms) {
  const totalRegistros = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalRegistros / 60);
  const s = totalRegistros % 60;
  return m + ":" + (s < 10 ? "0" : "") + s;
}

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

/* ========== INIT ========== */
lucide.createIcons();
