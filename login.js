    lucide.createIcons();

const htmlEl      = document.documentElement;
const toast       = document.getElementById("toast");
const mainNav     = document.getElementById("mainNav");
const menuBtn     = document.getElementById("menuBtn");
const authTitle   = document.getElementById("authTitle");
const authSubtitle= document.getElementById("authSubtitle");
const loginErrorBanner = document.getElementById("loginErrorBanner");
const loginErrorText   = document.getElementById("loginErrorText");
const inactiveModal    = document.getElementById("inactiveModal");
const sessionEndedBanner = document.getElementById("sessionEndedBanner");
const db = window.supabaseClient;

function profileToLegacyUser(authUser, profile){
  const roleMap = { administrador: "admin", operador: "bombeiro", cidadao: "cidadao" };
  return {
    id: authUser.id,
    nome: profile.nome,
    email: authUser.email,
    cpf: profile.cpf,
    nascimento: profile.nascimento,
    telefone: profile.telefone,
    genero: profile.genero || "",
    endereco: {
      cep: profile.cep || "",
      cidade: profile.cidade,
      uf: profile.uf
    },
    notifEmail: profile.notif_email,
    telefoneValidado: profile.telefone_validado,
    perfil: roleMap[profile.papel] || "cidadao",
    ativo: profile.ativo,
    criadoEm: new Date(profile.criado_em).getTime()
  };
}

function saveLocalSession(user){
  ["user", "operador", "admin"].forEach(key => localStorage.removeItem(key));
  const key = user.perfil === "admin" ? "admin" : user.perfil === "bombeiro" ? "operador" : "user";
  localStorage.setItem(key, JSON.stringify(user));
}

async function loadSignedInUser(authUser){
  const { data: profile, error } = await db
    .from("perfis")
    .select("*")
    .eq("id", authUser.id)
    .single();
  if(error) throw error;
  return profileToLegacyUser(authUser, profile);
}

function birthToISO(value){
  const [day, month, year] = value.split("/");
  return `${year}-${month}-${day}`;
}

function authErrorMessage(error, fallback){
  const message = (error?.message || "").toLowerCase();
  if(message.includes("email address not authorized")) return "Este projeto precisa de SMTP próprio para enviar e-mails a este endereço.";
  if(message.includes("rate limit") || message.includes("security purposes")) return "Aguarde um pouco antes de solicitar outro código.";
  if(message.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if(message.includes("email not confirmed")) return "Confirme o e-mail com o código recebido antes de entrar.";
  if(message.includes("token") || message.includes("otp")) return "Código inválido ou expirado.";
  return fallback;
}

function showToast(msg){
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}
function closeMenu(){
  mainNav.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
}
menuBtn.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
});
mainNav.querySelectorAll("a").forEach(a => a.addEventListener("click", closeMenu));
window.addEventListener("resize", () => { if(window.innerWidth > 800) closeMenu(); });

/* ========== JÁ ESTÁ LOGADO? Manda direto pro painel certo ========== */
/* (session-guard.js já rodou antes desta linha e limpou qualquer sessão
   inativa/inválida, então aqui só sobra sessão realmente válida) */
(function redirectIfAlreadyLoggedIn(){
  const params = new URLSearchParams(window.location.search);
  if(params.get("motivo")) return; // acabou de ser deslogado agora, não redireciona de novo

  /* Guard anti-loop: se já mandamos o navegador para outra página nos
     últimos 3 segundos e ele voltou para cá, alguma coisa está em ciclo
     (sessão inválida que o painel devolve para o login, por exemplo).
     Nesse caso limpamos a sessão e ficamos no login. */
  const ULTIMO = Number(sessionStorage.getItem("aq_redirect_ts") || 0);
  const VOLTAS = Number(sessionStorage.getItem("aq_redirect_n") || 0);
  if(Date.now() - ULTIMO < 3000){
    if(VOLTAS >= 2){
      console.warn("[login] loop de redirecionamento detectado — sessão limpa.");
      ["user","operador","admin"].forEach(k => localStorage.removeItem(k));
      sessionStorage.removeItem("aq_redirect_ts");
      sessionStorage.removeItem("aq_redirect_n");
      return;
    }
    sessionStorage.setItem("aq_redirect_n", String(VOLTAS + 1));
  } else {
    sessionStorage.setItem("aq_redirect_n", "0");
  }

  const admin    = JSON.parse(localStorage.getItem("admin") || "null");
  const operador = JSON.parse(localStorage.getItem("operador") || "null");
  const user     = JSON.parse(localStorage.getItem("user") || "null");

  let destino = null;
  if(admin)          destino = "painel-admin.html";
  else if(operador)  destino = "painel-bombeiro.html";
  else if(user)      destino = "minhas-denuncias.html";
  if(!destino) return;

  /* Nunca redireciona para a própria página */
  if(window.location.pathname.endsWith(destino)) return;

  sessionStorage.setItem("aq_redirect_ts", String(Date.now()));
  window.location.href = destino;
})();

/* Restaura a sessão segura do Supabase quando o localStorage do protótipo
   estiver vazio (por exemplo, após recarregar ou abrir uma nova aba). */
(async function restoreSupabaseSession(){
  if(["user", "operador", "admin"].some(key => localStorage.getItem(key))) return;
  try {
    const { data: { session } } = await db.auth.getSession();
    if(!session?.user) return;
    const user = await loadSignedInUser(session.user);
    if(user.ativo === false){
      await db.auth.signOut();
      openInactiveModal(user);
      return;
    }
    saveLocalSession(user);
    const destino = user.perfil === "admin" ? "painel-admin.html" : user.perfil === "bombeiro" ? "painel-bombeiro.html" : "minhas-denuncias.html";
    window.location.href = destino;
  } catch(error){
    console.error("[auth] Não foi possível restaurar a sessão:", error);
  }
})();

/* ========== TRATA ?motivo=desativado ========== */
(function handleMotivo(){
  const params = new URLSearchParams(window.location.search);
  const motivo = params.get("motivo");

  if(!motivo) return;

  const titleEl = document.getElementById("sessionEndedTitle");
  const msgEl   = document.getElementById("sessionEndedMsg");

  if(motivo === "desativado"){
    titleEl.textContent = "Sua sessão foi encerrada";
    msgEl.textContent   = "Sua conta foi desativada por um administrador. Contate o suporte para reativá-la.";
  } else if(motivo === "expirado"){
    titleEl.textContent = "Sessão expirada";
    msgEl.textContent   = "Sua sessão ficou inativa por muito tempo. Entre novamente para continuar.";
  } else if(motivo === "removido"){
    titleEl.textContent = "Conta removida";
    msgEl.textContent   = "Sua conta foi removida do sistema. Contate o suporte para mais informações.";
  } else {
    titleEl.textContent = "Sua sessão foi encerrada";
    msgEl.textContent   = "Entre novamente para continuar.";
  }

  sessionEndedBanner.classList.add("visible");
  lucide.createIcons();

  // Limpa a URL para não repetir em refresh
  window.history.replaceState({}, "", "login.html");
})();

document.getElementById("bannerClose").addEventListener("click", () => {
  sessionEndedBanner.classList.remove("visible");
});

/* ========== TABS ========== */
const tabs = document.querySelectorAll(".auth-tab");
const forms = {
  login: document.getElementById("loginForm"),
  signup: document.getElementById("signupForm")
};
function switchTab(tabName){
  tabs.forEach(t => t.classList.toggle("active", t.dataset.tab === tabName));
  Object.entries(forms).forEach(([name, el]) => el.classList.toggle("active", name === tabName));

  if(tabName === "login"){
    authTitle.textContent = "Bem-vindo de volta";
    authSubtitle.textContent = "Entre para acompanhar suas denúncias.";
  } else {
    authTitle.textContent = "Criar conta gratuita";
    authSubtitle.textContent = "Leva menos de 1 minuto. Você poderá acompanhar suas denúncias.";
  }
  loginErrorBanner.classList.remove("visible");
  if(tabName === "signup" && typeof goToStep === "function") goToStep(1);
}
tabs.forEach(t => t.addEventListener("click", () => {
  if(t.dataset.tab === "signup" && !forms.signup.classList.contains("active")) resetSignupForm();
  switchTab(t.dataset.tab);
}));
document.getElementById("switchToLogin")?.addEventListener("click", (e) => {
  e.preventDefault();
  switchTab("login");
});

/* ========== TOGGLE SENHA ========== */
document.querySelectorAll(".toggle-pass").forEach(btn => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    const isPass = input.type === "password";
    input.type = isPass ? "text" : "password";
    const oldIcon = btn.querySelector("i, svg");
    if(oldIcon) oldIcon.remove();
    const newIcon = document.createElement("i");
    newIcon.setAttribute("data-lucide", isPass ? "eye-off" : "eye");
    btn.appendChild(newIcon);
    lucide.createIcons();
  });
});

/* ========== VALIDAÇÃO ========== */
function markError(field){ field.classList.add("error"); }
function clearError(field){ field.classList.remove("error"); }
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

document.querySelectorAll(".field input, .field select").forEach(input => {
  input.addEventListener("input", () => {
    clearError(input.closest(".field"));
    loginErrorBanner.classList.remove("visible");
  });
});
document.getElementById("signupTerms").addEventListener("change", () => {
  const err = document.getElementById("signupTermsError");
  if(err) err.style.display = "none";
});

/* ========== LOGIN ========== */
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  loginErrorBanner.classList.remove("visible");

  let ok = true;
  const email = document.getElementById("loginEmail").value.trim();
  const pass  = document.getElementById("loginPass").value;
  const emailField = document.getElementById("loginEmailField");
  const passField  = document.getElementById("loginPassField");

  if(!emailRegex.test(email)){ markError(emailField); ok = false; } else clearError(emailField);
  if(pass.length < 6){ markError(passField); ok = false; } else clearError(passField);
  if(!ok){ showToast("Verifique os campos destacados."); return; }

  const submitBtn = e.submitter;
  if(submitBtn) submitBtn.disabled = true;

  let user;
  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password: pass });
    if(error) throw error;
    user = await loadSignedInUser(data.user);

    if(user.ativo === false){
      await db.auth.signOut();
      openInactiveModal(user);
      return;
    }
    saveLocalSession(user);
  } catch(error){
    console.error("[auth] Falha no login:", error);
    loginErrorText.textContent = authErrorMessage(error, "Não foi possível entrar agora.");
    loginErrorBanner.classList.add("visible");
    markError(passField);
    showToast("Não foi possível entrar.");
    return;
  } finally {
    if(submitBtn) submitBtn.disabled = false;
  }

  showToast("Login realizado com sucesso!");

  setTimeout(() => {
    if(user.perfil === "admin")         window.location.href = "painel-admin.html";
    else if(user.perfil === "bombeiro") window.location.href = "painel-bombeiro.html";
    else                                window.location.href = "minhas-denuncias.html";
  }, 700);
});

/* ========== MODAL INATIVO ========== */
function openInactiveModal(user){
  const title = inactiveModal.querySelector(".modal-title");
  const msg   = inactiveModal.querySelector(".modal-msg");
  title.textContent = "Conta desativada";
  msg.innerHTML = `A conta <strong>${AQ.esc(user.email)}</strong> foi desativada por um administrador. Entre em contato com o suporte para reativá-la.`;
  inactiveModal.classList.add("open");
  document.body.style.overflow = "hidden";
  lucide.createIcons();
}
function closeInactiveModal(){
  inactiveModal.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("inactiveClose").addEventListener("click", closeInactiveModal);
inactiveModal.addEventListener("click", (e) => { if(e.target === inactiveModal) closeInactiveModal(); });

/* ========== CADASTRO (2 ETAPAS) ========== */

/* Preenche a lista de estados */
(function fillUFs(){
  const sel = document.getElementById("signupUf");
  sel.innerHTML = AQ.UFS.map(uf =>
    `<option value="${uf}"${uf === "MT" ? " selected" : ""}>${uf}</option>`
  ).join("");
})();

/* Máscaras */
AQ.bindMask(document.getElementById("signupCpf"),   AQ.maskCPF);
AQ.bindMask(document.getElementById("signupBirth"), AQ.maskDate);
AQ.bindMask(document.getElementById("signupPhone"), AQ.maskPhone);
AQ.bindMask(document.getElementById("signupCep"),   AQ.maskCEP);

/* Medidor de força da senha */
const passInput = document.getElementById("signupPass");
const strengthEl = document.getElementById("signupStrength");
passInput.addEventListener("input", () => {
  const r = AQ.passwordStrength(passInput.value);
  strengthEl.className = "strength " + r.cls;
  strengthEl.querySelector(".lbl").textContent =
    passInput.value ? r.label : "Combine letras maiúsculas, números e símbolos";
});

/* Navegação entre etapas */
const signupForm = document.getElementById("signupForm");
let etapaAtual = 1;
let pendingSignup = null;

function resetSignupForm(){
  signupForm.reset();
  document.getElementById("signupNotif").checked = true;
  document.querySelectorAll('.verification-option').forEach(option =>
    option.classList.toggle("selected", option.querySelector('input').value === "email")
  );
  signupForm.querySelectorAll(".field.error").forEach(clearError);
  const termsError = document.getElementById("signupTermsError");
  if(termsError) termsError.style.display = "none";
  pendingSignup = null;
  goToStep(1);
}

document.querySelectorAll('input[name="verificationChannel"]').forEach(input => {
  input.addEventListener("change", () => {
    document.querySelectorAll('.verification-option').forEach(option =>
      option.classList.toggle("selected", option.contains(input))
    );
  });
});
function goToStep(n){
  signupForm.querySelectorAll(".step-pane").forEach(p =>
    p.classList.toggle("active", p.dataset.step === String(n))
  );
  signupForm.querySelectorAll(".step-dot").forEach(d => {
    const dn = Number(d.dataset.step);
    d.classList.toggle("active", dn === n);
    d.classList.toggle("done", dn < n);
  });
  signupForm.querySelectorAll(".step-line").forEach((line, i) => {
    line.classList.toggle("done", n > i + 1);
  });
  etapaAtual = n;
  document.querySelector(".auth-card").scrollIntoView({ behavior:"smooth", block:"start" });
}

function setFieldMsg(fieldId, msg){
  const field = document.getElementById(fieldId);
  const p = field && field.querySelector(".field-error-msg");
  if(p && msg) p.textContent = msg;
}

/* Valida a etapa 1 */
function validarEtapa1(){
  let ok = true;

  const nome  = document.getElementById("signupName").value.trim();
  const cpf   = document.getElementById("signupCpf").value;
  const nasc  = document.getElementById("signupBirth").value;
  const tel   = document.getElementById("signupPhone").value;
  const cep   = document.getElementById("signupCep").value.trim();
  const cidade= document.getElementById("signupCity").value.trim();

  if(nome.split(/\s+/).filter(Boolean).length < 2){
    setFieldMsg("signupNameField", "Informe seu nome e sobrenome.");
    markError(document.getElementById("signupNameField")); ok = false;
  } else clearError(document.getElementById("signupNameField"));

  if(!AQ.isValidCPF(cpf)){
    setFieldMsg("signupCpfField", "CPF inválido. Confira os números.");
    markError(document.getElementById("signupCpfField")); ok = false;
  } else if(AQ.cpfEmUso(cpf)){
    setFieldMsg("signupCpfField", "Este CPF já possui cadastro.");
    markError(document.getElementById("signupCpfField")); ok = false;
  } else clearError(document.getElementById("signupCpfField"));

  const nb = AQ.parseBirthDate(nasc);
  if(!nb.ok){
    const motivos = {
      formato:"Use o formato dd/mm/aaaa.",
      inexistente:"Esta data não existe.",
      futuro:"A data não pode estar no futuro.",
      antiga:"Data de nascimento inválida."
    };
    setFieldMsg("signupBirthField", motivos[nb.motivo] || "Data inválida.");
    markError(document.getElementById("signupBirthField")); ok = false;
  } else if(nb.idade < AQ.MIN_AGE){
    setFieldMsg("signupBirthField", `É preciso ter ao menos ${AQ.MIN_AGE} anos para criar conta.`);
    markError(document.getElementById("signupBirthField")); ok = false;
  } else clearError(document.getElementById("signupBirthField"));

  if(!AQ.isValidPhone(tel)){
    markError(document.getElementById("signupPhoneField")); ok = false;
  } else clearError(document.getElementById("signupPhoneField"));

  if(cep && !AQ.isValidCEP(cep)){
    markError(document.getElementById("signupCepField")); ok = false;
  } else clearError(document.getElementById("signupCepField"));

  if(cidade.length < 2){
    markError(document.getElementById("signupCityField")); ok = false;
  } else clearError(document.getElementById("signupCityField"));

  return ok;
}

document.getElementById("signupNext").addEventListener("click", () => {
  if(!validarEtapa1()){
    showToast("Verifique os campos destacados.");
    const primeiro = signupForm.querySelector('.step-pane[data-step="1"] .field.error input, .step-pane[data-step="1"] .field.error select');
    if(primeiro) primeiro.focus();
    return;
  }
  goToStep(2);
});

document.getElementById("signupBack").addEventListener("click", () => goToStep(1));

/* ========== VALIDAÇÃO DA ETAPA 2 ========== */
function validarEtapa2(){
  let ok = true;
  const email = document.getElementById("signupEmail").value.trim();
  const pass  = document.getElementById("signupPass").value;
  const pass2 = document.getElementById("signupPass2").value;
  const terms = document.getElementById("signupTerms").checked;

  const emailField = document.getElementById("signupEmailField");
  const passField  = document.getElementById("signupPassField");
  const pass2Field = document.getElementById("signupPass2Field");
  const termsError = document.getElementById("signupTermsError");

  if(!AQ.isValidEmail(email)){ markError(emailField); ok = false; } else clearError(emailField);
  if(pass.length < 8){ markError(passField); ok = false; } else clearError(passField);
  if(pass !== pass2 || !pass2){ markError(pass2Field); ok = false; } else clearError(pass2Field);

  if(!terms){ if(termsError) termsError.style.display = "block"; ok = false; }
  else { if(termsError) termsError.style.display = "none"; }

  if(!ok) return false;

  return true;
}

/* ========== ETAPA 3 — VERIFICAÇÃO ========== */
const codeInput  = document.getElementById("signupCode");
const codeField  = document.getElementById("signupCodeField");
const codeErrMsg = document.getElementById("signupCodeError");
const smsTimerEl = document.getElementById("smsTimer");
const smsResend  = document.getElementById("smsResend");
const verificationTarget = document.getElementById("verificationTarget");
const signupDeliveryError = document.getElementById("signupDeliveryError");
const signupDeliveryErrorText = document.getElementById("signupDeliveryErrorText");

function setDeliveryError(message){
  signupDeliveryErrorText.textContent = message;
  signupDeliveryError.classList.add("visible");
}
function clearDeliveryError(){ signupDeliveryError.classList.remove("visible"); }

/* Só aceita dígitos no campo de código */
codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
  clearError(codeField);
});

function collectSignupMetadata(){
  const nascimento = document.getElementById("signupBirth").value.trim();
  return {
    nome: document.getElementById("signupName").value.trim(),
    cpf: document.getElementById("signupCpf").value.trim(),
    nascimento: birthToISO(nascimento),
    telefone: document.getElementById("signupPhone").value.trim(),
    genero: document.getElementById("signupGender").value,
    cep: document.getElementById("signupCep").value.trim(),
    cidade: document.getElementById("signupCity").value.trim(),
    uf: document.getElementById("signupUf").value,
    notif_email: document.getElementById("signupNotif").checked
  };
}

async function enviarCodigo(reenvio){
  const channel = document.querySelector('input[name="verificationChannel"]:checked').value;
  const email = document.getElementById("signupEmail").value.trim();
  const pass = document.getElementById("signupPass").value;
  const phone = "+55" + document.getElementById("signupPhone").value.replace(/\D/g, "");

  if(channel === "sms"){
    const message = "SMS ainda precisa de um provedor configurado no Supabase. Selecione e-mail por enquanto.";
    setDeliveryError(message);
    showToast(message);
    return false;
  }

  try {
    clearDeliveryError();
    const { error } = await db.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, data: collectSignupMetadata() }
    });
    if(error) throw error;
    pendingSignup = { channel, email, phone, password: pass };
    verificationTarget.textContent = email;
    smsTimerEl.innerHTML = '<i data-lucide="mail-check"></i> Confira também a pasta de spam';
    codeInput.value = "";
    clearError(codeField);
    showToast(reenvio ? "Novo código enviado por e-mail." : "Código enviado por e-mail.");
    return true;
  } catch(error){
    console.error("[auth] Falha ao enviar código:", error);
    const message = authErrorMessage(error, "Não foi possível enviar o código. Tente novamente.");
    setDeliveryError(message);
    showToast(message);
    return false;
  }
}

document.getElementById("signupSendCode").addEventListener("click", async (e) => {
  if(!validarEtapa1()){ goToStep(1); showToast("Revise os dados da etapa 1."); return; }
  if(!validarEtapa2()){ showToast("Verifique os campos destacados."); return; }
  const button = e.currentTarget;
  const originalText = button.innerHTML;
  button.disabled = true;
  button.textContent = "Enviando código…";
  if(await enviarCodigo(false)){
    goToStep(3);
    setTimeout(() => codeInput.focus(), 250);
  }
  button.innerHTML = originalText;
  button.disabled = false;
  if(window.lucide) lucide.createIcons();
});

smsResend.addEventListener("click", async () => {
  smsResend.disabled = true;
  await enviarCodigo(true);
  setTimeout(() => { smsResend.disabled = false; }, 30000);
});
document.getElementById("signupBack2").addEventListener("click", () => goToStep(2));

/* ========== ENVIO FINAL — só grava depois do código conferido ========== */
signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  /* O submit só vale na etapa 3 (nas outras os botões são type="button") */
  if(etapaAtual !== 3) return;

  if(!validarEtapa1()){ goToStep(1); showToast("Revise os dados da etapa 1."); return; }
  if(!validarEtapa2()){ goToStep(2); showToast("Revise os dados de acesso."); return; }

  if(codeInput.value.length !== 6){
    codeErrMsg.textContent = "Digite os 6 dígitos do código recebido.";
    markError(codeField);
    codeInput.focus();
    return;
  }

  const submitBtn = e.submitter;
  if(submitBtn) submitBtn.disabled = true;
  try {
    if(!pendingSignup) throw new Error("Solicite um novo código.");
    const { data, error } = await db.auth.verifyOtp({
      email: pendingSignup.email,
      token: codeInput.value,
      type: "email"
    });
    if(error) throw error;
    const { error: passwordError } = await db.auth.updateUser({ password: pendingSignup.password });
    if(passwordError) throw passwordError;
    const newUser = await loadSignedInUser(data.user);
    saveLocalSession(newUser);
    clearError(codeField);
    resetSignupForm();
    showToast("Conta verificada e criada com sucesso!");
    setTimeout(() => { window.location.href = "minhas-denuncias.html"; }, 900);
  } catch(error){
    console.error("[auth] Falha na verificação:", error);
    codeErrMsg.textContent = authErrorMessage(error, "Código inválido ou expirado.");
    markError(codeField);
    showToast(codeErrMsg.textContent);
  } finally {
    if(submitBtn) submitBtn.disabled = false;
  }
});

/* ========== RECUPERAÇÃO DE SENHA POR CÓDIGO ========== */
const recoveryModal = document.getElementById("recoveryModal");
const recoveryEmail = document.getElementById("recoveryEmail");
const recoveryCode = document.getElementById("recoveryCode");
let recoveryEmailValue = "";

function recoveryStep(step){
  recoveryModal.querySelectorAll(".recovery-step").forEach(el =>
    el.classList.toggle("active", el.dataset.recoveryStep === String(step))
  );
}
function closeRecovery(){
  recoveryModal.classList.remove("open");
  document.body.style.overflow = "";
}
async function sendRecoveryCode(){
  const email = recoveryEmail.value.trim();
  if(!AQ.isValidEmail(email)){
    markError(document.getElementById("recoveryEmailField"));
    return false;
  }
  clearError(document.getElementById("recoveryEmailField"));
  const { error } = await db.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if(error) throw error;
  recoveryEmailValue = email;
  return true;
}

document.getElementById("forgotPassLink").addEventListener("click", (e) => {
  e.preventDefault();
  recoveryModal.classList.add("open");
  document.body.style.overflow = "hidden";
  recoveryEmail.value = document.getElementById("loginEmail").value.trim();
  recoveryCode.value = "";
  recoveryStep(1);
  setTimeout(() => recoveryEmail.focus(), 100);
});
document.getElementById("recoveryClose").addEventListener("click", closeRecovery);
recoveryModal.addEventListener("click", e => { if(e.target === recoveryModal) closeRecovery(); });
document.getElementById("recoverySend").addEventListener("click", async (e) => {
  e.currentTarget.disabled = true;
  try {
    if(await sendRecoveryCode()){
      document.getElementById("recoveryMessage").textContent = `Enviamos um código de 6 dígitos para ${recoveryEmailValue}.`;
      recoveryStep(2);
      recoveryCode.focus();
      showToast("Código de recuperação enviado.");
    }
  } catch(error){ showToast(authErrorMessage(error, "Não foi possível enviar o código.")); }
  finally { e.currentTarget.disabled = false; }
});
document.getElementById("recoveryResend").addEventListener("click", async (e) => {
  e.currentTarget.disabled = true;
  try { await sendRecoveryCode(); showToast("Novo código enviado."); }
  catch(error){ showToast(authErrorMessage(error, "Não foi possível reenviar o código.")); }
  setTimeout(() => { e.currentTarget.disabled = false; }, 30000);
});
recoveryCode.addEventListener("input", () => {
  recoveryCode.value = recoveryCode.value.replace(/\D/g, "").slice(0, 6);
  clearError(document.getElementById("recoveryCodeField"));
});
document.getElementById("recoveryVerify").addEventListener("click", async (e) => {
  if(recoveryCode.value.length !== 6){
    markError(document.getElementById("recoveryCodeField"));
    showToast("Digite os 6 dígitos do código recebido.");
    recoveryCode.focus();
    return;
  }
  e.currentTarget.disabled = true;
  try {
    const { error } = await db.auth.verifyOtp({ email: recoveryEmailValue, token: recoveryCode.value, type: "email" });
    if(error) throw error;
    recoveryStep(3);
    document.getElementById("recoveryMessage").textContent = "Código confirmado. Agora escolha uma nova senha.";
    document.getElementById("recoveryPass").focus();
  } catch(error){
    markError(document.getElementById("recoveryCodeField"));
    showToast(authErrorMessage(error, "Código inválido ou expirado."));
  } finally { e.currentTarget.disabled = false; }
});
document.getElementById("recoverySave").addEventListener("click", async (e) => {
  const pass = document.getElementById("recoveryPass").value;
  const pass2 = document.getElementById("recoveryPass2").value;
  const passField = document.getElementById("recoveryPassField");
  const pass2Field = document.getElementById("recoveryPass2Field");
  if(pass.length < 8){ markError(passField); return; } else clearError(passField);
  if(pass !== pass2){ markError(pass2Field); return; } else clearError(pass2Field);
  e.currentTarget.disabled = true;
  try {
    const { error } = await db.auth.updateUser({ password: pass });
    if(error) throw error;
    await db.auth.signOut();
    closeRecovery();
    document.getElementById("loginEmail").value = recoveryEmailValue;
    document.getElementById("loginPass").value = "";
    showToast("Senha alterada. Entre com a nova senha.");
  } catch(error){ showToast(authErrorMessage(error, "Não foi possível alterar a senha.")); }
  finally { e.currentTarget.disabled = false; }
});

document.addEventListener("keydown", (e) => {
  if(e.key === "Escape" && inactiveModal.classList.contains("open")) closeInactiveModal();
  if(e.key === "Escape" && recoveryModal.classList.contains("open")) closeRecovery();
});
