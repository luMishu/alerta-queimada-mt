
if (!window.lucide) window.lucide = { createIcons: function () {} };

(function (global) {
  "use strict";

  const AQ = global.AQ || (global.AQ = {});

  AQ.configurarAcessoBombeiros = function (avisar) {
    document.querySelectorAll("[data-acesso-bombeiros]").forEach(link => {
      link.addEventListener("click", event => {
        const perfil = AQ.auth.current?.perfil;
        if (!perfil) return;
        event.preventDefault();
        if (perfil === "admin") location.assign("painel-admin.html");
        else if (perfil === "bombeiro") location.assign("painel-bombeiro.html");
        else avisar("O painel é restrito ao Corpo de Bombeiros. Entre com uma conta de bombeiro.");
      });
    });
  };

  AQ.feedbackAtualizacao = function (botao, estado) {
    botao.dataset.atualizacao = estado;
    const aviso = botao.parentElement.querySelector(".aviso-atualizacao");
    if (!aviso) return;
    const mensagens = {
      carregando: "Atualizando…",
      pronto: "Dados atualizados.",
      falha: "Atualização incompleta. Tente novamente."
    };
    aviso.textContent = mensagens[estado];
  };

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
      return v
        .replace(/^(\d{2})(\d)/, "($1) $2")
        .replace(/(\d{4})(\d{1,4})$/, "$1-$2");
    }
    return v
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
  };

  AQ.maskCEP = function (v) {
    v = (v || "").replace(/\D/g, "").slice(0, 8);
    return v.replace(/^(\d{5})(\d)/, "$1-$2");
  };

  AQ.maskDate = function (v) {
    v = (v || "").replace(/\D/g, "").slice(0, 8);
    return v
      .replace(/^(\d{2})(\d)/, "$1/$2")
      .replace(/^(\d{2})\/(\d{2})(\d)/, "$1/$2/$3");
  };

  AQ.onlyDigits = function (v) { return (v || "").replace(/\D/g, ""); };

  AQ.bindMask = function (input, maskFn) {
    if (!input) return;
    input.addEventListener("input", function () {
      const start = input.selectionStart;
      const before = input.value.length;
      input.value = maskFn(input.value);
      const after = input.value.length;
      if (start !== null && start < before) {
        const pos = Math.max(0, start + (after - before));
        input.setSelectionRange(pos, pos);
      }
    });
  };

  AQ.isValidCPF = function (cpf) {
    cpf = AQ.onlyDigits(cpf);
    if (cpf.length !== 11) return false;
    if (/^(\d)\1{10}$/.test(cpf)) return false;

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

  AQ.parseBirthDate = function (v) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((v || "").trim());
    if (!m) return { ok: false, motivo: "formato" };

    const dia = +m[1], mes = +m[2], ano = +m[3];
    const d = new Date(ano, mes - 1, dia);
    const valido = d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia;
    if (!valido) return { ok: false, motivo: "inexistente" };

    const hoje = new Date();
    if (d > hoje) return { ok: false, motivo: "futuro" };

    let idade = hoje.getFullYear() - ano;
    const antes = (hoje.getMonth() + 1) < mes || ((hoje.getMonth() + 1) === mes && hoje.getDate() < dia);
    if (antes) idade--;

    if (idade > 120) return { ok: false, motivo: "antiga" };
    return { ok: true, idade: idade, date: d };
  };

  AQ.MIN_AGE = 16;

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
      { label: "Muito fraca", cls: "s0" },
      { label: "Fraca",       cls: "s1" },
      { label: "Razoável",    cls: "s2" },
      { label: "Boa",         cls: "s3" },
      { label: "Forte",       cls: "s4" }
    ];
    return Object.assign({ score: score }, mapa[score]);
  };

  AQ.iniciais = function (nome, email) {
    const base = (nome || email || "U").trim();
    const partes = base.split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    }
    return base.substring(0, 2).toUpperCase();
  };

  AQ.UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG",
            "PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

  AQ.escapeHtml = function (s) {
    if (s === null || s === undefined) return "";
    return String(s).replace(/[&<>"'`=\/]/g, function (c) {
      return {
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
        "'": "&#39;", "`": "&#96;", "=": "&#61;", "/": "&#47;"
      }[c];
    });
  };

  AQ.esc = AQ.escapeHtml;

  AQ.debounce = function (fn, ms) {
    ms = ms || 300;
    let t = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  };

  AQ.fmtDate = function (value, opts) {
    if (value === null || value === undefined || value === "") return "—";
    const d = (value instanceof Date) ? value : new Date(value);
    if (isNaN(d.getTime())) return "—";
    try {
      return d.toLocaleString("pt-BR", opts || {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (e) {
      return "—";
    }
  };

  AQ.fmtDateShort = function (value) {
    return AQ.fmtDate(value, { day: "2-digit", month: "2-digit", year: "numeric" });
  };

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

  AQ.confirm = function (opts) {
    opts = opts || {};
    const titulo    = opts.titulo || "Confirmar ação";
    const mensagem  = opts.mensagem || "Deseja continuar?";
    const okLabel   = opts.confirmar || "Confirmar";
    const noLabel   = opts.cancelar || "Cancelar";
    const perigo    = !!opts.perigo;

    return new Promise(function (resolve) {
      injetarCssConfirm();

      const janela = document.createElement("dialog");
      janela.className = "aq-confirm-ov";
      janela.setAttribute("role", "alertdialog");
      janela.setAttribute("aria-label", titulo);
      janela.innerHTML =
        '<form class="aq-confirm-box" method="dialog">' +
          '<h3>' + AQ.escapeHtml(titulo) + '</h3>' +
          '<p>' + AQ.escapeHtml(mensagem) + '</p>' +
          '<div class="aq-confirm-acts">' +
            '<button value="0" autofocus>' + AQ.escapeHtml(noLabel) + '</button>' +
            '<button value="1" class="' + (perigo ? "perigo" : "ok") + '">' +
              AQ.escapeHtml(okLabel) +
            '</button>' +
          '</div>' +
        '</form>';
      janela.addEventListener("close", () => {
        const confirmado = janela.returnValue === "1";
        janela.remove();
        resolve(confirmado);
      }, { once: true });
      document.body.appendChild(janela);
      janela.showModal();
    });
  };

  function injetarCssConfirm() {
    if (document.getElementById("aq-confirm-css")) return;
    const st = document.createElement("style");
    st.id = "aq-confirm-css";
    st.textContent = `
    .aq-confirm-ov{position:fixed;inset:0;background:rgba(15,10,5,.55);backdrop-filter:blur(3px);
      width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:16px}
    .aq-confirm-ov[open]{display:flex;align-items:center;justify-content:center}
    .aq-confirm-ov::backdrop{background:transparent}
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

  AQ.hashString = function (str) {
    str = String(str || "");
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
    }
    return h >>> 0;
  };

  AQ.seededOffset = function (seed, amplitude) {
    amplitude = amplitude || 1;
    const h = AQ.hashString(seed);
    const r1 = (h % 10000) / 10000;
    const r2 = (Math.imul(h, 2654435761) >>> 0) % 10000 / 10000;
    return {
      dx: (r1 - 0.5) * amplitude,
      dy: (r2 - 0.5) * amplitude
    };
  };

  AQ.AVATAR_MAX_BYTES = 5 * 1024 * 1024;
  AQ.AVATAR_TIPOS = ["image/jpeg", "image/png", "image/webp"];

  AQ.redimensionarAvatar = function (file, lado, qualidade) {
    lado = lado || 256;
    qualidade = qualidade || 0.85;

    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("Nenhum arquivo selecionado."));
      if (AQ.AVATAR_TIPOS.indexOf(file.type) === -1) {
        return reject(new Error("Formato não aceito. Use JPG, PNG ou WEBP."));
      }
      if (file.size > AQ.AVATAR_MAX_BYTES) {
        return reject(new Error("Imagem muito grande (máx. " + AQ.formatBytes(AQ.AVATAR_MAX_BYTES) + ")."));
      }

      const reader = new FileReader();
      reader.onerror = function () { reject(new Error("Não foi possível ler o arquivo.")); };
      reader.onload = function () {
        const img = new Image();
        img.onerror = function () { reject(new Error("Arquivo de imagem inválido.")); };
        img.onload = function () {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = lado;
            canvas.height = lado;
            const ctx = canvas.getContext("2d");

            const corte = Math.min(img.width, img.height);
            const sx = (img.width - corte) / 2;
            const sy = (img.height - corte) / 2;

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, lado, lado);
            ctx.drawImage(img, sx, sy, corte, corte, 0, 0, lado, lado);

            resolve(canvas.toDataURL("image/jpeg", qualidade));
          } catch (e) {
            reject(new Error("Falha ao processar a imagem."));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  AQ.renderAvatar = function (user, size, font, bg) {
    user = user || {};
    size = size || 30;
    font = font || Math.round(size * 0.38);
    bg = bg || "var(--orange,#e8622c)";

    const base = "width:" + size + "px;height:" + size + "px;border-radius:50%;flex:none;";

    if (user.avatarDataUrl) {
      return '<img class="aq-avatar-img" alt="Foto de perfil" src="' +
        AQ.escapeHtml(user.avatarDataUrl) + '" style="' + base + 'object-fit:cover;display:block" />';
    }
    return '<span class="aq-avatar-ini" style="' + base +
      "display:grid;place-items:center;background:" + bg +
      ";color:#fff;font-weight:800;letter-spacing:.3px;font-size:" + font + 'px">' +
      AQ.escapeHtml(AQ.iniciais(user.nome, user.email)) + "</span>";
  };

})(window);