/* ==========================================================
   GUARDA DE SESSÃO ATIVA — Alerta Queimada MT
   ----------------------------------------------------------
   Problema que este arquivo resolve:
   Quando um admin desativa um usuário (cidadão, bombeiro ou
   admin) no painel-admin, a sessão desse usuário em outra aba
   continuava "logada" até ele recarregar a página ou tentar
   logar de novo.

   O que este script faz, sem mexer na estrutura do projeto:
   1) Ao carregar qualquer página que o incluir, revalida o
      usuário da sessão (localStorage "user"/"operador"/"admin")
      contra a lista "oficial" (localStorage "users" ou
      "internal_users").
   2) Fica escutando o evento "storage", que o navegador dispara
      automaticamente em TODAS as outras abas/janelas da mesma
      origem sempre que o admin altera o localStorage. Isso faz
      a sessão cair na hora, sem precisar de F5.
   3) Como reforço (alguns navegadores/abas não disparam
      "storage" em certos cenários), revalida a cada 5s.

   Basta incluir:
     <script src="js/controle-sessao.js"></script>
   antes do script principal de cada página protegida.
   ========================================================== */
(function () {
  "use strict";

  // Cada "papel" de sessão e a lista onde ele deve ser conferido
  const ROLES = {
    user: "users",
    // cidadão
    operador: "internal_users",
    // bombeiro
    admin: "internal_users", // administrador
  };
  function safeParse(json) {
    try {
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }
  function getActiveRole() {
    // Descobre qual papel está logado nesta aba (o app só usa um por vez)
    for (const perfil of Object.keys(ROLES)) {
      if (localStorage.getItem(perfil)) return perfil;
    }
    return null;
  }

  // Retorna true se a sessão continua válida, false se deve ser encerrada
  function sessionIsValid(perfil) {
    const atual = safeParse(localStorage.getItem(perfil) || "null");
    if (!atual) return true; // nada pra validar

    const lista = safeParse(localStorage.getItem(ROLES[perfil]) || "[]") || [];
    if (!lista.length) return true; // lista ainda não existe

    /* Procura primeiro pelo id; se a sessão não tiver id (contas antigas,
       contas de demonstração), cai para o e-mail. Sem os dois, não há como
       validar — mantém a sessão. */
    let recente = null;
    if (atual.id) {
      recente =
        lista.find(function (u) {
          return u.id === atual.id;
        }) || null;
    }
    if (!recente && atual.email) {
      const alvo = String(atual.email).toLowerCase();
      recente =
        lista.find(function (u) {
          return (u.email || "").toLowerCase() === alvo;
        }) || null;
    }
    if (!recente && !atual.id && !atual.email) return true;

    /* Usuário removido da lista OU marcado como inativo -> sessão inválida */
    if (!recente || recente.ativo === false) return false;
    return true;
  }
  function endSession(motivo) {
    ["user", "operador", "admin"].forEach(function (k) {
      localStorage.removeItem(k);
    });
    // Evita loop de redirecionamento se já estivermos no login
    if (!/login\.html$/i.test(window.location.pathname)) {
      window.location.href = "entrar.html?motivo=" + encodeURIComponent(motivo);
    }
  }
  function checkNow() {
    const perfil = getActiveRole();
    if (!perfil) return;
    if (!sessionIsValid(perfil)) endSession("desativado");
  }

  // 1) Checagem imediata ao carregar a página
  checkNow();

  // 2) Checagem em tempo real quando outra aba altera as listas de usuários
  window.addEventListener("storage", function (e) {
    if (e.key === "users" || e.key === "internal_users" || e.key === null) {
      checkNow();
    }
  });

  // 3) Reforço periódico
  setInterval(checkNow, 5000);
})();
