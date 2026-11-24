/* ==========================================================
   js/limite-tentativas.js — Alerta Queimada MT
   ----------------------------------------------------------
   Bloqueio temporário por tentativas erradas, em 3 camadas:

   1) Por CONTA (e-mail ou telefone)
      - 5 tentativas erradas → bloqueia progressivamente
      - Duração: 1min → 5min → 15min → 1h (escala)
      - O contador reseta após 24h sem falhas

   2) Por SESSÃO/DISPOSITIVO (navegador)
      - 10 tentativas erradas em 15min → bloqueia 15min
      - Protege contra ataque que troca de conta toda hora

   3) Por CÓDIGO gerado
      - 3 tentativas erradas no mesmo código → invalida
      - Já existe dentro do js/verificacao-sms.js e do fluxo de e-mail

   Tudo em localStorage (protótipo). Em produção, isso vive
   no back-end, com Redis/memcached. Aqui é só para demonstração.

   API pública:
     AQRateLimit.checkAccount(identificador)  → { bloqueado, restaMs, tentativas }
     AQRateLimit.registerFail(identificador)  → { bloqueado, restaMs, tentativas, nivel }
     AQRateLimit.resetAccount(identificador)  → limpa o contador da conta
     AQRateLimit.checkSession()               → { bloqueado, restaMs }
     AQRateLimit.registerSessionFail()        → { bloqueado, restaMs }
     AQRateLimit.clearSession()               → limpa o contador da sessão
     AQRateLimit.clearAll()                   → limpa tudo
   ========================================================== */
(function (global) {
  "use strict";

  const AQ = global.AQ || (global.AQ = {});

  /* ================= CHAVES ================= */
  const KEY_ACCOUNTS = "aq_rl_accounts"; // mapa identificador -> estado
  const KEY_SESSION = "aq_rl_session"; // estado da sessão/dispositivo

  /* ================= CONFIG - POR CONTA ================= */
  const CONTA_MAX_TENT = 5; // tentativas antes de bloquear
  const CONTA_ESCALONADO = [
    // durações progressivas
    60 * 1000,
    // 1 min  (1º bloqueio)
    5 * 60 * 1000,
    // 5 min  (2º bloqueio)
    15 * 60 * 1000,
    // 15 min (3º bloqueio)
    60 * 60 * 1000, // 1 h    (4º+ bloqueios)
  ];
  const CONTA_RESET_MS = 24 * 60 * 60 * 1000; // 24h sem falhas → zera

  /* ================= CONFIG - POR SESSÃO ================= */
  const SESSAO_MAX_TENT = 10; // tentativas
  const SESSAO_JANELA_MS = 15 * 60 * 1000; // em 15 min
  const SESSAO_BLOQ_MS = 15 * 60 * 1000; // bloqueia por 15 min

  /* ================= HELPERS ================= */
  function lerMapa() {
    try {
      return JSON.parse(localStorage.getItem(KEY_ACCOUNTS) || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function gravarMapa(m) {
    try {
      localStorage.setItem(KEY_ACCOUNTS, JSON.stringify(m));
    } catch (e) {}
  }
  function lerSessao() {
    try {
      return JSON.parse(localStorage.getItem(KEY_SESSION) || "null");
    } catch (e) {
      return null;
    }
  }
  function gravarSessao(s) {
    if (!s) localStorage.removeItem(KEY_SESSION);
    else {
      try {
        localStorage.setItem(KEY_SESSION, JSON.stringify(s));
      } catch (e) {}
    }
  }

  /* Normaliza o identificador (e-mail em minúsculo, telefone só dígitos) */
  function normalizar(id) {
    if (!id) return "";
    const s = String(id).trim();
    if (s.indexOf("@") !== -1) return "e:" + s.toLowerCase();
    return "t:" + s.replace(/\D/g, "");
  }

  /* ================= POR CONTA ================= */
  function checkAccount(identificador) {
    const chave = normalizar(identificador);
    if (!chave)
      return {
        bloqueado: false,
        restaMs: 0,
        tentativas: 0,
        nivel: 0,
      };
    const mapa = lerMapa();
    const st = mapa[chave];
    if (!st)
      return {
        bloqueado: false,
        restaMs: 0,
        tentativas: 0,
        nivel: 0,
      };

    /* Reseta se ficou muito tempo sem falhas */
    if (st.ultimaFalha && Date.now() - st.ultimaFalha > CONTA_RESET_MS) {
      delete mapa[chave];
      gravarMapa(mapa);
      return {
        bloqueado: false,
        restaMs: 0,
        tentativas: 0,
        nivel: 0,
      };
    }

    /* Ainda bloqueado? */
    if (st.bloqueadoAte && Date.now() < st.bloqueadoAte) {
      return {
        bloqueado: true,
        restaMs: st.bloqueadoAte - Date.now(),
        tentativas: st.tentativas || 0,
        nivel: st.nivel || 1,
      };
    }

    /* Bloqueio expirou mas mantemos o contador de tentativas
       (para escalar se voltar a errar) */
    return {
      bloqueado: false,
      restaMs: 0,
      tentativas: st.tentativas || 0,
      nivel: st.nivel || 0,
    };
  }
  function registerFail(identificador) {
    const chave = normalizar(identificador);
    if (!chave)
      return {
        bloqueado: false,
        restaMs: 0,
        tentativas: 0,
        nivel: 0,
      };
    const mapa = lerMapa();
    const agora = Date.now();
    const st = mapa[chave] || {
      tentativas: 0,
      nivel: 0,
      ultimaFalha: 0,
      bloqueadoAte: 0,
    };

    /* Se já passou muito tempo sem falhas, zera */
    if (st.ultimaFalha && agora - st.ultimaFalha > CONTA_RESET_MS) {
      st.tentativas = 0;
      st.nivel = 0;
    }
    st.tentativas = (st.tentativas || 0) + 1;
    st.ultimaFalha = agora;

    /* Atingiu o limite? Bloqueia com duração escalonada */
    if (st.tentativas >= CONTA_MAX_TENT) {
      st.nivel = Math.min((st.nivel || 0) + 1, CONTA_ESCALONADO.length);
      const dur = CONTA_ESCALONADO[st.nivel - 1];
      st.bloqueadoAte = agora + dur;
      st.tentativas = 0; // zera para contar de novo pós-bloqueio
    }
    mapa[chave] = st;
    gravarMapa(mapa);
    return checkAccount(identificador);
  }
  function resetAccount(identificador) {
    const chave = normalizar(identificador);
    if (!chave) return;
    const mapa = lerMapa();
    delete mapa[chave];
    gravarMapa(mapa);
  }

  /* ================= POR SESSÃO ================= */
  function checkSession() {
    const st = lerSessao();
    if (!st)
      return {
        bloqueado: false,
        restaMs: 0,
      };

    /* Bloqueio ainda ativo? */
    if (st.bloqueadoAte && Date.now() < st.bloqueadoAte) {
      return {
        bloqueado: true,
        restaMs: st.bloqueadoAte - Date.now(),
      };
    }

    /* Limpa tentativas antigas (fora da janela) */
    const agora = Date.now();
    const tentativas = (st.tentativas || []).filter((t) => agora - t < SESSAO_JANELA_MS);
    if (tentativas.length !== (st.tentativas || []).length) {
      st.tentativas = tentativas;
      gravarSessao(st);
    }
    return {
      bloqueado: false,
      restaMs: 0,
    };
  }
  function registerSessionFail() {
    const agora = Date.now();
    const st = lerSessao() || {
      tentativas: [],
      bloqueadoAte: 0,
    };

    /* Limpa antigas */
    st.tentativas = (st.tentativas || []).filter((t) => agora - t < SESSAO_JANELA_MS);
    st.tentativas.push(agora);

    /* Atingiu o limite? */
    if (st.tentativas.length >= SESSAO_MAX_TENT) {
      st.bloqueadoAte = agora + SESSAO_BLOQ_MS;
      st.tentativas = [];
    }
    gravarSessao(st);
    return checkSession();
  }
  function clearSession() {
    gravarSessao(null);
  }
  function clearAll() {
    localStorage.removeItem(KEY_ACCOUNTS);
    localStorage.removeItem(KEY_SESSION);
  }

  /* ================= API ================= */
  AQ.RateLimit = {
    checkAccount,
    registerFail,
    resetAccount,
    checkSession,
    registerSessionFail,
    clearSession,
    clearAll,
    /* Constantes expostas para a UI montar mensagens */
    CONTA_MAX_TENT,
    SESSAO_MAX_TENT,
    SESSAO_JANELA_MS,
    CONTA_ESCALONADO,
    /* Helpers de formatação */
    formatMs(ms) {
      ms = Math.max(0, ms);
      const s = Math.ceil(ms / 1000);
      if (s < 60) return s + "s";
      const m = Math.ceil(s / 60);
      if (m < 60) return m + " min";
      const h = Math.ceil(m / 60);
      return h + " h";
    },
  };
})(window);
