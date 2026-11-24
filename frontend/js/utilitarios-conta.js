/* ==========================================================
   ACCOUNT UTILS — Alerta Queimada MT
   ----------------------------------------------------------
   Funções compartilhadas entre o cadastro (entrar.html) e o
   menu/editor de perfil (js/menu-conta.js):
     - máscaras de CPF, telefone, CEP e data
     - validação de CPF (dígitos verificadores)
     - validação de data de nascimento / idade
     - força de senha
     - hash simples de senha (apenas para o protótipo!)

   IMPORTANTE: o hash aqui é ofuscação, NÃO segurança real.
   Em produção isso vira bcrypt/argon2 no back-end.
   ========================================================== */
(function (global) {
  "use strict";

  const AQ = global.AQ || (global.AQ = {});

  /* ---------------- MÁSCARAS ---------------- */
  AQ.maskCPF = function (v) {
    v = (v || "").replace(/\D/g, "").slice(0, 11);
    return v
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  };
  AQ.maskPhone = function (v) {
    v = (v || "").replace(/\D/g, "").slice(0, 11);
    if (v.length <= 10) {
      return v.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d{1,4})$/, "$1-$2");
    }
    return v.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d{1,4})$/, "$1-$2");
  };
  AQ.maskCEP = function (v) {
    v = (v || "").replace(/\D/g, "").slice(0, 8);
    return v.replace(/^(\d{5})(\d)/, "$1-$2");
  };
  AQ.maskDate = function (v) {
    v = (v || "").replace(/\D/g, "").slice(0, 8);
    return v.replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2})\/(\d{2})(\d)/, "$1/$2/$3");
  };
  AQ.onlyDigits = function (v) {
    return (v || "").replace(/\D/g, "");
  };

  /* Liga a máscara a um input, preservando o cursor no fim */
  AQ.bindMask = function (campo, maskFn) {
    if (!campo) return;
    campo.addEventListener("input", function () {
      const inicio = campo.selectionStart;
      const before = campo.value.length;
      campo.value = maskFn(campo.value);
      const after = campo.value.length;
      if (inicio !== null && inicio < before) {
        const pos = Math.max(0, inicio + (after - before));
        campo.setSelectionRange(pos, pos);
      }
    });
  };

  /* ---------------- VALIDAÇÕES ---------------- */
  AQ.isValidCPF = function (cpf) {
    cpf = AQ.onlyDigits(cpf);
    if (cpf.length !== 11) return false;
    if (/^(\d)\1{10}$/.test(cpf)) return false; // 111.111.111-11 etc.

    let soma = 0;
    for (let i = 0; i < 9; i++) soma += parseInt(cpf[i], 10) * (10 - i);
    let d1 = (soma * 10) % 11;
    if (d1 === 10) d1 = 0;
    if (d1 !== parseInt(cpf[9], 10)) return false;
    soma = 0;
    for (let i = 0; i < 10; i++) soma += parseInt(cpf[i], 10) * (11 - i);
    let d2 = (soma * 10) % 11;
    if (d2 === 10) d2 = 0;
    return d2 === parseInt(cpf[10], 10);
  };
  AQ.isValidEmail = function (email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim());
  };
  AQ.isValidPhone = function (v) {
    const d = AQ.onlyDigits(v);
    return d.length === 10 || d.length === 11;
  };
  AQ.isValidCEP = function (v) {
    return AQ.onlyDigits(v).length === 8;
  };

  /* Aceita "dd/mm/aaaa" e devolve {ok, idade, date} */
  AQ.parseBirthDate = function (v) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((v || "").trim());
    if (!m)
      return {
        ok: false,
        motivo: "formato",
      };
    const dia = +m[1],
      mes = +m[2],
      ano = +m[3];
    const d = new Date(ano, mes - 1, dia);
    const valido = d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia;
    if (!valido)
      return {
        ok: false,
        motivo: "inexistente",
      };
    const hoje = new Date();
    if (d > hoje)
      return {
        ok: false,
        motivo: "futuro",
      };
    let idade = hoje.getFullYear() - ano;
    const antes =
      hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia);
    if (antes) idade--;
    if (idade > 120)
      return {
        ok: false,
        motivo: "antiga",
      };
    return {
      ok: true,
      idade: idade,
      date: d,
    };
  };
  AQ.MIN_AGE = 16;

  /* ---------------- FORÇA DA SENHA ---------------- */
  /* Retorna {score:0..4, label, cls} */
  AQ.passwordStrength = function (pass) {
    pass = pass || "";
    let score = 0;
    if (pass.length >= 8) score++;
    if (pass.length >= 12) score++;
    if (/[a-z]/.test(pass) && /[A-Z]/.test(pass)) score++;
    if (/\d/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;
    if (pass.length < 6) score = 0;
    score = Math.min(score, 4);
    const mapa = [
      {
        label: "Muito fraca",
        cls: "s0",
      },
      {
        label: "Fraca",
        cls: "s1",
      },
      {
        label: "Razoável",
        cls: "s2",
      },
      {
        label: "Boa",
        cls: "s3",
      },
      {
        label: "Forte",
        cls: "s4",
      },
    ];
    return Object.assign(
      {
        score: score,
      },
      mapa[score],
    );
  };

  /* ---------------- "HASH" DE SENHA (protótipo) ---------------- */
  AQ.hashSenha = function (senha) {
    const base = "aqmt::" + (senha || "");
    let h1 = 0x811c9dc5,
      h2 = 0x01000193;
    for (let i = 0; i < base.length; i++) {
      const c = base.charCodeAt(i);
      h1 = ((h1 ^ c) * 16777619) >>> 0;
      h2 = (h2 + c * (i + 7)) >>> 0;
    }
    return "v1$" + h1.toString(36) + h2.toString(36);
  };

  /* Compara senha digitada com o que está salvo.
     Contas antigas/demo sem senha salva continuam aceitando qualquer
     senha com 6+ caracteres (comportamento original do protótipo). */
  AQ.checkSenha = function (usuario, senhaDigitada) {
    if (!usuario || !usuario.senhaHash) return (senhaDigitada || "").length >= 6;
    return AQ.hashSenha(senhaDigitada) === usuario.senhaHash;
  };

  /* ---------------- PESSOAS / LISTAS ---------------- */
  AQ.listKeyForRole = function (perfil) {
    return perfil === "user" ? "users" : "internal_users";
  };
  AQ.readList = function (chave) {
    try {
      return JSON.parse(localStorage.getItem(chave) || "[]") || [];
    } catch (e) {
      return [];
    }
  };
  AQ.saveList = function (chave, lista) {
    localStorage.setItem(chave, JSON.stringify(lista));
  };
  AQ.cpfEmUso = function (cpf, ignoreId) {
    const alvo = AQ.onlyDigits(cpf);
    if (!alvo) return false;
    return ["users", "internal_users"].some(function (k) {
      return AQ.readList(k).some(function (u) {
        return AQ.onlyDigits(u.cpf || "") === alvo && u.id !== ignoreId;
      });
    });
  };
  AQ.emailEmUso = function (email, ignoreId) {
    const alvo = (email || "").trim().toLowerCase();
    if (!alvo) return false;
    return ["users", "internal_users"].some(function (k) {
      return AQ.readList(k).some(function (u) {
        return (u.email || "").toLowerCase() === alvo && u.id !== ignoreId;
      });
    });
  };
  AQ.iniciais = function (nome, email) {
    const base = (nome || email || "U").trim();
    const partes = base.split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    }
    return base.substring(0, 2).toUpperCase();
  };
  AQ.UFS = [
    "AC",
    "AL",
    "AP",
    "AM",
    "BA",
    "CE",
    "DF",
    "ES",
    "GO",
    "MA",
    "MT",
    "MS",
    "MG",
    "PA",
    "PB",
    "PR",
    "PE",
    "PI",
    "RJ",
    "RN",
    "RS",
    "RO",
    "RR",
    "SC",
    "SP",
    "SE",
    "TO",
  ];

  /* ---------------- SEGURANÇA / STRINGS ---------------- */
  /* Escapa texto antes de jogar em innerHTML. Use SEMPRE que o
     conteúdo vier do usuário (nome, endereço, descrição, etc.). */
  AQ.escapeHtml = function (s) {
    if (s === null || s === undefined) return "";
    return String(s).replace(/[&<>"'`=\/]/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
        "`": "&#96;",
        "=": "&#61;",
        "/": "&#47;",
      }[c];
    });
  };

  /* Atalho curto, usado nos templates das páginas */
  AQ.esc = AQ.escapeHtml;

  /* ---------------- TEMPO ---------------- */
  AQ.debounce = function (fn, ms) {
    ms = ms || 300;
    let t = null;
    return function () {
      const args = arguments,
        ctx = this;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(ctx, args);
      }, ms);
    };
  };

  /* Data segura: nunca devolve "Invalid Date" nem quebra com null */
  AQ.fmtDate = function (valorLocal, opts) {
    if (valorLocal === null || valorLocal === undefined || valorLocal === "") return "—";
    const d = valorLocal instanceof Date ? valorLocal : new Date(valorLocal);
    if (isNaN(d.getTime())) return "—";
    try {
      return d.toLocaleString(
        "pt-BR",
        opts || {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        },
      );
    } catch (e) {
      return "—";
    }
  };
  AQ.fmtDateShort = function (valorLocal) {
    return AQ.fmtDate(valorLocal, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  /* ---------------- FORMATOS ---------------- */
  /* Protocolo no padrão AQ-2026-000123 */
  AQ.maskProtocol = function (v) {
    let s = (v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (s.startsWith("AQ")) s = s.slice(2);
    s = s.replace(/[^0-9]/g, "").slice(0, 10);
    if (!s) return "";
    let out = "AQ-" + s.slice(0, 4);
    if (s.length > 4) out += "-" + s.slice(4);
    return out;
  };
  AQ.formatBytes = function (bytes, casas) {
    bytes = Number(bytes) || 0;
    if (bytes <= 0) return "0 B";
    const un = ["B", "KB", "MB", "GB"];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), un.length - 1);
    const val = bytes / Math.pow(1024, i);
    const d = casas === undefined ? (i === 0 ? 0 : 1) : casas;
    return val.toFixed(d).replace(".", ",") + " " + un[i];
  };

  /* ---------------- CONFIRMAÇÃO UNIFICADA ---------------- */
  /* Substitui os confirm() e modais improvisados de cada página.
     Uso: AQ.confirm({titulo, mensagem, confirmar, cancelar, perigo})
          .then(ok => { ... })                                        */
  AQ.confirm = function (opts) {
    opts = opts || {};
    const titulo = opts.titulo || "Confirmar ação";
    const mensagem = opts.mensagem || "Deseja continuar?";
    const okLabel = opts.confirmar || "Confirmar";
    const noLabel = opts.cancelar || "Cancelar";
    const perigo = !!opts.perigo;
    return new Promise(function (resolve) {
      injetarCssConfirm();
      const previousFocus = document.activeElement;
      const ov = document.createElement("div");
      ov.className = "aq-confirm-ov";
      ov.innerHTML =
        '<div class="aq-confirm-box" role="alertdialog" aria-modal="true">' +
        "<h3>" +
        AQ.escapeHtml(titulo) +
        "</h3>" +
        "<p>" +
        (opts.html ? mensagem : AQ.escapeHtml(mensagem)) +
        "</p>" +
        '<div class="aq-confirm-acts">' +
        '<button type="button" data-r="0">' +
        AQ.escapeHtml(noLabel) +
        "</button>" +
        '<button type="button" data-r="1" class="' +
        (perigo ? "perigo" : "ok") +
        '">' +
        AQ.escapeHtml(okLabel) +
        "</button>" +
        "</div>" +
        "</div>";
      function fechar(valor) {
        document.removeEventListener("keydown", onKey);
        ov.remove();
        if (previousFocus?.isConnected) previousFocus.focus();
        document.body.style.overflow = "";
        resolve(valor);
      }
      function onKey(e) {
        if (e.key === "Escape") fechar(false);
        if (e.key === "Tab") {
          const buttons = [...ov.querySelectorAll("button")];
          const primeiro = buttons[0],
            ultimo = buttons[buttons.length - 1];
          if (e.shiftKey && document.activeElement === primeiro) {
            e.preventDefault();
            ultimo.focus();
          } else if (!e.shiftKey && document.activeElement === ultimo) {
            e.preventDefault();
            primeiro.focus();
          }
        }
      }
      ov.addEventListener("click", function (e) {
        if (e.target === ov) return fechar(false);
        const b = e.target.closest("button[data-r]");
        if (b) fechar(b.dataset.r === "1");
      });
      document.addEventListener("keydown", onKey);
      const confirmTitle = ov.querySelector("h3");
      confirmTitle.id = "aq-confirm-title-" + Date.now();
      ov.querySelector('[role="alertdialog"]').setAttribute("aria-labelledby", confirmTitle.id);
      document.body.appendChild(ov);
      document.body.style.overflow = "hidden";
      const btn = ov.querySelector('button[data-r="0"]');
      if (btn) btn.focus();
    });
  };
  function injetarCssConfirm() {
    if (document.getElementById("aq-confirm-css")) return;
    const st = document.createElement("style");
    st.id = "aq-confirm-css";
    st.textContent = `
    .aq-confirm-ov{position:fixed;inset:0;background:rgba(15,10,5,.55);backdrop-filter:blur(3px);
      display:flex;align-items:center;justify-content:center;padding:16px;z-index:400}
    .aq-confirm-box{background:var(--card-bg,#fff);border:1px solid var(--border,#e5e5e5);
      border-radius:16px;padding:22px;max-width:420px;width:100%;
      box-shadow:var(--shadow-lg,0 20px 50px rgba(0,0,0,.2));
      font-family:inherit;color:var(--text,#222);animation:aqCfIn .18s ease}
    @keyframes aqCfIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
    .aq-confirm-box h3{margin:0 0 8px;font-size:16.5px;font-weight:800}
    .aq-confirm-box p{margin:0 0 18px;font-size:13.5px;line-height:1.55;color:var(--muted,#888)}
    .aq-confirm-acts{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}
    .aq-confirm-acts button{border-radius:9px;padding:10px 18px;font:inherit;font-size:13.5px;
      font-weight:700;cursor:pointer;border:1px solid var(--border,#e5e5e5);
      background:var(--card-bg,#fff);color:var(--text,#222)}
    .aq-confirm-acts button:hover{border-color:var(--orange,#e8622c);color:var(--orange,#e8622c)}
    .aq-confirm-acts button.ok{background:var(--orange,#e8622c);border-color:var(--orange,#e8622c);color:#fff}
    .aq-confirm-acts button.ok:hover{background:var(--orange-dark,#c94f1f);color:#fff}
    .aq-confirm-acts button.perigo{background:var(--danger,#dc2626);border-color:var(--danger,#dc2626);color:#fff}
    .aq-confirm-acts button.perigo:hover{filter:brightness(.92);color:#fff}
    `;
    document.head.appendChild(st);
  }

  /* ---------------- ALEATORIEDADE ESTÁVEL ---------------- */
  /* Hash simples (32 bits) de uma string, sempre igual para a mesma
     entrada — serve de "semente" para dar pseudo-aleatoriedade que
     NÃO muda a cada re-render. */
  AQ.hashString = function (str) {
    str = String(str || "");
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
    }
    return h >>> 0; // força inteiro sem sinal
  };

  /* Deslocamento (dx, dy) determinístico a partir de uma semente
     (ex.: o protocolo de uma denúncia), no intervalo
     [-amplitude/2, amplitude/2] em cada eixo.
      Usado para "espalhar" no mapa denúncias que só têm a cidade (sem
     coordenada exata): cada uma cai sempre no MESMO ponto dentro da
     cidade, em vez de pular de lugar a cada atualização do mapa de
     calor (o que acontecia com Math.random() puro). */
  AQ.seededOffset = function (seed, amplitude) {
    amplitude = amplitude || 1;
    const h = AQ.hashString(seed);
    // dois números pseudo-aleatórios independentes a partir do mesmo hash
    const r1 = (h % 10000) / 10000;
    const r2 = ((Math.imul(h, 2654435761) >>> 0) % 10000) / 10000;
    return {
      dx: (r1 - 0.5) * amplitude,
      dy: (r2 - 0.5) * amplitude,
    };
  };

  /* ---------------- AVATAR ---------------- */
  AQ.AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB de arquivo bruto
  AQ.AVATAR_TIPOS = ["image/jpeg", "image/png", "image/webp"];

  /* Lê o arquivo, redimensiona num <canvas> e devolve um Data URL JPEG.
     Corta no centro para sair sempre quadrado. */
  AQ.redimensionarAvatar = function (file, lado, qualidade) {
    lado = lado || 256;
    qualidade = qualidade || 0.85;
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("Nenhum arquivo selecionado."));
      if (AQ.AVATAR_TIPOS.indexOf(file.type) === -1) {
        return reject(new Error("Formato não aceito. Use JPG, PNG ou WEBP."));
      }
      if (file.size > AQ.AVATAR_MAX_BYTES) {
        return reject(
          new Error("Imagem muito grande (máx. " + AQ.formatBytes(AQ.AVATAR_MAX_BYTES) + ")."),
        );
      }
      const reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Não foi possível ler o arquivo."));
      };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () {
          reject(new Error("Arquivo de imagem inválido."));
        };
        img.onload = function () {
          try {
            const tela = document.createElement("canvas");
            tela.width = lado;
            tela.height = lado;
            const ctx = tela.getContext("2d");
            const corte = Math.min(img.width, img.height);
            const sx = (img.width - corte) / 2;
            const sy = (img.height - corte) / 2;
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, lado, lado);
            ctx.drawImage(img, sx, sy, corte, corte, 0, 0, lado, lado);
            resolve(tela.toDataURL("image/jpeg", qualidade));
          } catch (e) {
            reject(new Error("Falha ao processar a imagem."));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  /* Devolve o HTML do avatar: <img> se houver foto, iniciais se não.
     Já sai escapado — pode ir direto para innerHTML. */
  AQ.renderAvatar = function (usuarioLocal, size, font, bg) {
    usuarioLocal = usuarioLocal || {};
    size = size || 30;
    font = font || Math.round(size * 0.38);
    bg = bg || "var(--orange,#e8622c)";
    const base = "width:" + size + "px;height:" + size + "px;border-radius:50%;flex:none;";
    if (usuarioLocal.avatarDataUrl) {
      return (
        '<img class="aq-avatar-img" alt="Foto de perfil" src="' +
        AQ.escapeHtml(usuarioLocal.avatarDataUrl) +
        '" style="' +
        base +
        'object-fit:cover;display:block" />'
      );
    }
    return (
      '<span class="aq-avatar-ini" style="' +
      base +
      "display:grid;place-items:center;background:" +
      bg +
      ";color:#fff;font-weight:800;letter-spacing:.3px;font-size:" +
      font +
      'px">' +
      AQ.escapeHtml(AQ.iniciais(usuarioLocal.nome, usuarioLocal.email)) +
      "</span>"
    );
  };

  /* Log de auditoria (mesma chave já usada pelo painel-admin) */
  AQ.log = function (usuario, acao, detalhe) {
    try {
      const logs = JSON.parse(localStorage.getItem("audit_logs") || "[]");
      logs.push({
        quando: Date.now(),
        usuario: usuario || "-",
        acao: acao,
        detalhe: detalhe || "",
      });
      localStorage.setItem("audit_logs", JSON.stringify(logs));
    } catch (e) {
      /* silencioso */
    }
  };
})(window);
