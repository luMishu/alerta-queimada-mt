/* ==========================================================
   js/verificacao-sms.js — Alerta Queimada MT
   ----------------------------------------------------------
   ⚠️ DEMONSTRAÇÃO. Não existe envio real de SMS aqui.

   Este módulo simula um provedor de SMS inteiramente no
   navegador: gera um código de 6 dígitos, guarda em
   localStorage("sms_verify") e o "entrega" de três formas:
     - console.log (prefixo [DEMONSTRAÇÃO SMS])
     - AQ.smsStatus().codigoMock (para a UI mostrar em ambiente
       de demonstração)
     - evento "aq:sms" no document

   Quando existir back-end, troque o corpo de smsStart/smsVerify
   por chamadas à API. A assinatura das funções não muda.

   Regras aplicadas:
     - código de 6 dígitos
     - validade (TTL) de 5 minutos
     - máximo de 3 tentativas erradas
     - cooldown de 60s entre envios
   ========================================================== */
(function (global) {
  "use strict";

  const AQ = global.AQ || (global.AQ = {});
  const KEY = "sms_verify";
  const TTL_MS = 5 * 60 * 1000; // 5 minutos
  const MAX_TENT = 3; // tentativas erradas
  const COOLDOWN = 60 * 1000; // 60s entre reenvios

  AQ.SMS_TTL_MS = TTL_MS;
  AQ.SMS_MAX_TENT = MAX_TENT;
  AQ.SMS_COOLDOWN = COOLDOWN;
  function ler() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "null");
    } catch (e) {
      return null;
    }
  }
  function gravar(st) {
    if (!st) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(st));
  }
  function gerarCodigo() {
    /* DEMONSTRAÇÃO: em produção quem gera é o provedor de SMS */
    let c = "";
    if (global.crypto && global.crypto.getRandomValues) {
      const buf = new Uint32Array(6);
      global.crypto.getRandomValues(buf);
      for (let i = 0; i < 6; i++) c += String(buf[i] % 10);
    } else {
      for (let i = 0; i < 6; i++) c += String(Math.floor(Math.random() * 10));
    }
    return c;
  }
  function digitos(tel) {
    return String(tel || "").replace(/\D/g, "");
  }
  function mascarar(tel) {
    const d = digitos(tel);
    if (d.length < 4) return "seu número";
    return "(" + d.slice(0, 2) + ") ••••-" + d.slice(-4);
  }

  /* ---------- API PÚBLICA ---------- */

  /* Inicia (ou reenvia) a verificação.
     Retorna {ok, erro, esperarMs, status} */
  AQ.smsStart = function (telefone) {
    const tel = digitos(telefone);
    if (tel.length !== 10 && tel.length !== 11) {
      return {
        ok: false,
        erro: "telefone",
        mensagem: "Número de celular inválido.",
      };
    }
    const st = ler();
    const agora = Date.now();
    if (st && st.telefone === tel && st.enviadoEm && agora - st.enviadoEm < COOLDOWN) {
      const esperar = COOLDOWN - (agora - st.enviadoEm);
      return {
        ok: false,
        erro: "cooldown",
        esperarMs: esperar,
        mensagem: "Aguarde " + Math.ceil(esperar / 1000) + "s para pedir um novo código.",
      };
    }
    const codigo = gerarCodigo();
    const novo = {
      telefone: tel,
      codigo: codigo,
      // DEMONSTRAÇÃO: em produção o código NUNCA fica no cliente
      enviadoEm: agora,
      expiraEm: agora + TTL_MS,
      tentativas: 0,
      verificado: false,
      reenvios: st && st.telefone === tel ? (st.reenvios || 0) + 1 : 0,
    };
    gravar(novo);
    console.log("[MOCK SMS] Código para " + mascarar(tel) + ": " + codigo + " (válido por 5 min)");
    try {
      document.dispatchEvent(
        new CustomEvent("aq:sms", {
          detail: {
            telefone: tel,
            codigo: codigo,
            mock: true,
          },
        }),
      );
    } catch (e) {
      /* ambientes sem CustomEvent */
    }
    return {
      ok: true,
      status: AQ.smsStatus(),
      codigoMock: codigo,
    };
  };

  /* Confere o código digitado.
     Retorna {ok, erro, restantes, mensagem} */
  AQ.smsVerify = function (codigoDigitado) {
    const st = ler();
    const cod = String(codigoDigitado || "").replace(/\D/g, "");
    if (!st) {
      return {
        ok: false,
        erro: "sem_codigo",
        mensagem: "Peça um código antes de verificar.",
      };
    }
    if (Date.now() > st.expiraEm) {
      gravar(null);
      return {
        ok: false,
        erro: "expirado",
        mensagem: "O código expirou. Peça um novo.",
      };
    }
    if (st.tentativas >= MAX_TENT) {
      return {
        ok: false,
        erro: "bloqueado",
        mensagem: "Muitas tentativas. Peça um novo código.",
      };
    }
    if (cod.length !== 6) {
      return {
        ok: false,
        erro: "formato",
        mensagem: "Digite os 6 dígitos do código.",
      };
    }
    if (cod !== st.codigo) {
      st.tentativas++;
      gravar(st);
      const restantes = MAX_TENT - st.tentativas;
      if (restantes <= 0) {
        return {
          ok: false,
          erro: "bloqueado",
          restantes: 0,
          mensagem: "Código incorreto. Limite de tentativas atingido — peça um novo.",
        };
      }
      return {
        ok: false,
        erro: "incorreto",
        restantes: restantes,
        mensagem:
          "Código incorreto. Restam " +
          restantes +
          (restantes === 1 ? " tentativa." : " tentativas."),
      };
    }
    st.verificado = true;
    st.verificadoEm = Date.now();
    gravar(st);
    return {
      ok: true,
      telefone: st.telefone,
      mensagem: "Número verificado!",
    };
  };

  /* Estado atual, para a UI montar timer, botão de reenvio, etc. */
  AQ.smsStatus = function () {
    const st = ler();
    if (!st) {
      return {
        ativo: false,
        verificado: false,
        restaMs: 0,
        podeReenviarEmMs: 0,
        tentativasRestantes: MAX_TENT,
      };
    }
    const agora = Date.now();
    return {
      ativo: agora <= st.expiraEm,
      verificado: !!st.verificado,
      telefone: st.telefone,
      telefoneMascarado: mascarar(st.telefone),
      restaMs: Math.max(0, st.expiraEm - agora),
      podeReenviarEmMs: Math.max(0, COOLDOWN - (agora - st.enviadoEm)),
      tentativasRestantes: Math.max(0, MAX_TENT - (st.tentativas || 0)),
      reenvios: st.reenvios || 0,
      codigoMock: st.codigo, // DEMONSTRAÇÃO: sumirá quando houver back-end
    };
  };
  AQ.smsClear = function () {
    gravar(null);
  };

  /* Marca no objeto de usuário que o telefone foi validado.
     Devolve uma cópia — quem chama decide onde persistir. */
  AQ.marcarTelefoneValidado = function (usuario, telefone) {
    const tel = digitos(telefone || (usuario && usuario.telefone));
    return Object.assign({}, usuario || {}, {
      telefoneValidado: true,
      telefoneValidadoEm: Date.now(),
      telefoneValidadoNumero: tel,
    });
  };
  AQ.smsMascarar = mascarar;

  /* Formata milissegundos como m:ss, para o timer da tela */
  AQ.smsTimerLabel = function (ms) {
    const totalRegistros = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalRegistros / 60);
    const s = totalRegistros % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  };
})(window);
