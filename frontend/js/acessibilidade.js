/* ACESSIBILIDADE */
/* Melhorias compartilhadas de navegação, formulários e avisos de urgência. */
(() => {
  const main = document.querySelector("main");
  if (main) {
    main.id ||= "conteudo-principal";
    main.tabIndex = -1;
    const skip = document.createElement("a");
    skip.className = "skip-link";
    skip.href = "#" + main.id;
    skip.textContent = "Pular para o conteúdo";
    skip.addEventListener("click", () => main.focus({ preventScroll: true }));
    document.body.prepend(skip);
  }
  document.querySelectorAll(".toast, #toast").forEach((el) => {
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-atomic", "true");
  });
  document.querySelectorAll(".chips, .radio-group").forEach((grupo, indice) => {
    const buttons = [...grupo.querySelectorAll(".chip, .radio-pill")];
    if (!buttons.length) return;
    grupo.setAttribute("role", "radiogroup");
    const rotulo = grupo.previousElementSibling;
    if (rotulo?.matches(".section-label")) {
      rotulo.id ||= `opcoes-titulo-${indice}`;
      grupo.setAttribute("aria-labelledby", rotulo.id);
    } else if (grupo.id === "riskGroup")
      grupo.setAttribute("aria-label", "Há pessoas ou animais em risco?");
    else if (!grupo.hasAttribute("aria-label")) {
      const nomes = {
        typeChips: "Tipo de ocorrência",
        severityChips: "Tamanho estimado do fogo",
        linkGroup: "Forma de acompanhamento",
        situationGroup: "Situação do fogo",
        teamGroup: "Equipe no local",
      };
      grupo.setAttribute("aria-label", nomes[grupo.id] || "Escolha uma opção");
    }
    const sincronizar = () =>
      buttons.forEach((botao) => {
        const ativo = botao.classList.contains("active");
        botao.setAttribute("role", "radio");
        botao.setAttribute("aria-checked", String(ativo));
        botao.removeAttribute("aria-pressed");
        botao.tabIndex = 0;
      });
    sincronizar();
    new MutationObserver(sincronizar).observe(grupo, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    grupo.addEventListener("keydown", (evento) => {
      const atual = buttons.indexOf(document.activeElement);
      if (
        atual < 0 ||
        !["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"].includes(evento.key)
      )
        return;
      evento.preventDefault();
      const proximo =
        evento.key === "Home"
          ? 0
          : evento.key === "End"
            ? buttons.length - 1
            : (atual +
                (["ArrowRight", "ArrowDown"].includes(evento.key) ? 1 : -1) +
                buttons.length) %
              buttons.length;
      buttons[proximo].click();
      buttons[proximo].focus();
    });
  });
  document.querySelectorAll(".check-item").forEach((itemAtual) => {
    // Itens sem checkbox nativo usam o comportamento de checkbox acessível.
    if (itemAtual.querySelector("input")) return;
    itemAtual.tabIndex = 0;
    itemAtual.setAttribute("role", "checkbox");
    const sincronizar = () =>
      itemAtual.setAttribute("aria-checked", String(itemAtual.classList.contains("checked")));
    sincronizar();
    new MutationObserver(sincronizar).observe(itemAtual, {
      attributes: true,
      attributeFilter: ["class"],
    });
    itemAtual.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        itemAtual.click();
      }
    });
  });
  document.querySelectorAll(".field").forEach((campoAtual, indice) => {
    const campo = campoAtual.querySelector("input,textarea,select");
    if (!campo) return;
    const descriptions = [...campoAtual.querySelectorAll(".field-hint,.field-error-msg")];
    const ids = new Set((campo.getAttribute("aria-describedby") || "").split(" ").filter(Boolean));
    descriptions.forEach((el, i) => {
      el.id ||= `campo-ajuda-${indice}-${i}`;
      ids.add(el.id);
    });
    if (ids.size) campo.setAttribute("aria-describedby", [...ids].join(" "));
    const sincronizar = () =>
      campo.setAttribute("aria-invalid", String(campoAtual.classList.contains("error")));
    sincronizar();
    new MutationObserver(sincronizar).observe(campoAtual, {
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  document.querySelectorAll("form").forEach((formulario) =>
    formulario.addEventListener("submit", () => {
      // Os validadores existentes exibem os erros durante o mesmo evento.
      queueMicrotask(() => {
        const primeiro = formulario.querySelector(
          ".field.error input,.field.error select,.field.error textarea,.radio-group.error button,.chips.error button",
        );
        if (primeiro) {
          let pai = primeiro.parentElement;
          while (pai) {
            if (pai.tagName === "DETAILS") pai.open = true;
            pai = pai.parentElement;
          }
          primeiro.focus();
        } else if (formulario.querySelector("#lgpdError")?.style.display === "block")
          formulario.querySelector("#lgpdConsent")?.focus();
      });
    }),
  );
  document.querySelectorAll("label.upload[for]").forEach((rotulo) => {
    const campo = document.getElementById(rotulo.htmlFor);
    if (!campo) return;
    rotulo.tabIndex = 0;
    rotulo.setAttribute("role", "button");
    rotulo.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter" || evento.key === " ") {
        evento.preventDefault();
        campo.click();
      }
    });
  });
  document.addEventListener("keydown", (evento) => {
    const menu = document.getElementById("mainNav");
    const botao = document.getElementById("menuBtn");
    if (
      evento.defaultPrevented ||
      document.querySelector(
        "dialog[open],.modal-overlay.open,.aq-um-wrap.open",
      )
    )
      return;
    if (evento.key === "Escape" && menu?.classList.contains("open") && botao) {
      menu.classList.remove("open");
      botao.setAttribute("aria-expanded", "false");
      botao.focus();
    }
  });
  const risk = document.getElementById("riskGroup");
  const warning = document.getElementById("riskEmergency");
  if (risk && warning) {
    const sincronizar = () => {
      warning.hidden = !risk.querySelector('[data-value="sim"].active');
    };
    sincronizar();
    new MutationObserver(sincronizar).observe(risk, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }
})();
/* NAVEGACAO ACESSIVEL */
/* Sem alterar as regras de envio ou o armazenamento da aplicação. */
(() => {
  const $ = (selector) => document.querySelector(selector);
  // Telas que não carregam um controlador legado de menu usam a navegação compartilhada.
  const standaloneNav =
    document.body.classList.contains("citizen-workspace") ||
    location.pathname.split("/").pop() === "acompanhar.html";
  if (standaloneNav) {
    const nav = $("#mainNav"),
      botao = $("#menuBtn");
    const fechar = () => {
      nav?.classList.remove("open");
      botao?.setAttribute("aria-expanded", "false");
    };
    botao?.addEventListener("click", () => {
      const abrir = nav.classList.toggle("open");
      botao.setAttribute("aria-expanded", String(abrir));
    });
    nav?.querySelectorAll("a").forEach((ligacao) => ligacao.addEventListener("click", fechar));
    window.addEventListener("resize", () => {
      if (innerWidth > 800) fechar();
    });
  }
  const menuButton = $("#menuBtn");
  if (menuButton && $("#mainNav")) menuButton.setAttribute("aria-controls", "mainNav");
  document.querySelectorAll("nav").forEach((nav) => {
    if (!nav.hasAttribute("aria-label")) nav.setAttribute("aria-label", "Navegação principal");
  });
  document.querySelectorAll(".error-banner,.field-error-msg,.group-error").forEach((el) => {
    el.setAttribute("role", "alert");
    el.setAttribute("aria-atomic", "true");
  });
  document.querySelectorAll(".table-wrap").forEach((wrap, i) => {
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    const titulo = wrap.closest(".card")?.querySelector("h3");
    if (titulo) {
      titulo.id ||= "tabela-titulo-" + i;
      wrap.setAttribute("aria-labelledby", titulo.id);
    } else wrap.setAttribute("aria-label", "Tabela com rolagem horizontal");
  });
  const modalStates = new Map();
  document.querySelectorAll(".modal-overlay").forEach((overlay, i) => {
    const modal = overlay.querySelector('[role="dialog"],.modal');
    if (!modal) return;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.tabIndex = -1;
    const titulo = modal.querySelector("h2,h3,.modal-title");
    if (titulo) {
      titulo.id ||= "janela-titulo-" + i;
      modal.setAttribute("aria-labelledby", titulo.id);
    }
    let wasOpen = false,
      anterior = null;
    const sincronizar = () => {
      const abrir = overlay.classList.contains("open");
      if (abrir === wasOpen) return;
      wasOpen = abrir;
      overlay.setAttribute("aria-hidden", String(!abrir));
      if (abrir) {
        anterior = document.activeElement;
        modalStates.set(overlay, modal);
        (
          modal.querySelector(
            "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)",
          ) || modal
        ).focus();
      } else {
        modalStates.delete(overlay);
        if (anterior?.isConnected) anterior.focus();
      }
    };
    overlay.setAttribute("aria-hidden", "true");
    new MutationObserver(sincronizar).observe(overlay, {
      attributes: true,
      attributeFilter: ["class"],
    });
    sincronizar();
  });
  document.addEventListener("keydown", (evento) => {
    if (evento.key !== "Tab" || $("dialog[open]")) return;
    const modal = [...modalStates.values()].at(-1);
    if (!modal) return;
    const focusable = [
      ...modal.querySelectorAll(
        'a[href],button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
      ),
    ].filter(
      (el) => !el.hidden && !el.closest("[hidden]") && getComputedStyle(el).display !== "none",
    );
    if (!focusable.length) {
      evento.preventDefault();
      modal.focus();
      return;
    }
    const primeiro = focusable[0],
      ultimo = focusable.at(-1);
    if (
      evento.shiftKey &&
      (document.activeElement === primeiro || !modal.contains(document.activeElement))
    ) {
      evento.preventDefault();
      ultimo.focus();
    } else if (
      !evento.shiftKey &&
      (document.activeElement === ultimo || !modal.contains(document.activeElement))
    ) {
      evento.preventDefault();
      primeiro.focus();
    }
  });
  // Marcas e ícones decorativos não repetem os textos dos controles.
  document
    .querySelectorAll("[data-lucide]")
    .forEach((el) => el.setAttribute("aria-hidden", "true"));
})();
/* INCLUSAO */
/* Preferências locais de acessibilidade e integração oficial do VLibras. */
(() => {
  "use strict";

  const raiz = document.documentElement,
    chave = "aq-accessibility-v1";
  const padrao = {
    scale: 100,
    contrast: false,
    spacing: false,
    links: false,
    motion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
    alvos: false,
  };
  let preferencias = {
    ...padrao,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(chave) || "null");
    if (saved) {
      for (const k of ["contrast", "spacing", "links", "motion", "alvos"])
        preferencias[k] = saved[k] === true;
      if ([100, 125, 150, 175, 200].includes(saved.scale)) preferencias.scale = saved.scale;
    }
  } catch {}
  const acionador = document.createElement("button");
  acionador.type = "button";
  acionador.className = "inclusion-trigger";
  acionador.id = "inclusion-trigger";
  acionador.setAttribute("aria-label", "Acessibilidade");
  acionador.title = "Opções de acessibilidade";
  acionador.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5 12 10l8-1.5M12 10v5m0 0-4 6m4-6 4 6"/></svg>';
  acionador.setAttribute("aria-haspopup", "dialog");
  acionador.setAttribute("aria-controls", "inclusion-panel");
  const painel = document.createElement("dialog");
  painel.id = "inclusion-panel";
  painel.className = "inclusion-panel";
  painel.setAttribute("aria-labelledby", "inclusion-title");
  painel.innerHTML = `<div class="inclusion-heading"><h2 id="inclusion-title">Acessibilidade</h2><button type="button" id="inclusion-close" aria-label="Fechar opções de acessibilidade">×</button></div><p>Escolha os ajustes que facilitam sua leitura. Eles serão mantidos neste navegador.</p><fieldset><legend>Tamanho dos textos</legend><div class="inclusion-font"><button type="button" id="inclusion-smaller" aria-label="Diminuir textos">A−</button><output id="inclusion-size" aria-live="polite">100%</output><button type="button" id="inclusion-larger" aria-label="Aumentar textos">A+</button></div></fieldset><fieldset><legend>Leitura e navegação</legend><label><input type="checkbox" data-preference="contrast"> Alto contraste</label><label><input type="checkbox" data-preference="spacing"> Mais espaço entre textos</label><label><input type="checkbox" data-preference="links"> Destacar links</label><label><input type="checkbox" data-preference="motion"> Reduzir movimentos e animações</label><label><input type="checkbox" data-preference="alvos"> Ampliar botões e campos</label></fieldset><section class="inclusion-libras" aria-labelledby="inclusion-libras-title"><h3 id="inclusion-libras-title">Tradução para Libras</h3><p>Use o botão do VLibras na lateral direita para abrir o tradutor.</p><p id="inclusion-libras-status" role="status">Carregando VLibras…</p><button type="button" id="inclusion-libras-retry" hidden>Tentar carregar VLibras novamente</button></section><section class="inclusion-libras" id="inclusion-leitura" aria-labelledby="inclusion-leitura-titulo" hidden>
    <h3 id="inclusion-leitura-titulo">Leitura em voz alta</h3>
    <p>Selecione um trecho da página antes de abrir esta janela. A leitura usa uma voz instalada no dispositivo.</p>
    <button type="button" id="inclusion-ler">Ler trecho selecionado</button>
    <button type="button" id="inclusion-parar-leitura" disabled>Parar leitura</button>
    <p id="inclusion-estado-leitura" role="status"></p>
  </section><p class="inclusion-keyboard">Use Tab para avançar, Shift + Tab para voltar, Enter ou Espaço para acionar controles e Esc para fechar.</p><button type="button" id="inclusion-reset">Restaurar preferências</button>`;
  document.body.append(acionador, painel);
  const $ = (id) => document.getElementById(id);
  const announce = document.createElement("div");
  announce.className = "inclusion-sr-only";
  announce.setAttribute("role", "status");
  announce.setAttribute("aria-live", "polite");
  document.body.append(announce);
  const sintetizador = window.speechSynthesis;
  let trechoSelecionado = "";
  const estadoLeitura = $("inclusion-estado-leitura");
  const botaoParar = $("inclusion-parar-leitura");
  let leituraAtual;
  function pararLeitura() {
    if (!leituraAtual) return;
    leituraAtual = null;
    sintetizador.cancel();
    botaoParar.disabled = true;
    estadoLeitura.textContent = "Leitura interrompida.";
  }
  if (sintetizador && window.SpeechSynthesisUtterance) {
    $("inclusion-leitura").hidden = false;
    $("inclusion-ler").onclick = () => {
      if (!trechoSelecionado) {
        estadoLeitura.textContent = "Selecione um trecho na página antes de abrir a janela.";
        return;
      }
      if (trechoSelecionado.length > 500) {
        estadoLeitura.textContent = "Selecione um trecho de até 500 caracteres.";
        return;
      }
      const vozes = sintetizador.getVoices().filter(voz => voz.localService);
      const voz = vozes.find(voz => /^pt[-_]BR$/i.test(voz.lang))
        || vozes.find(voz => /^pt(?:[-_]|$)/i.test(voz.lang));
      if (!voz) {
        estadoLeitura.textContent = "Nenhuma voz em português está disponível no dispositivo.";
        return;
      }
      pararLeitura();
      const leitura = new SpeechSynthesisUtterance(trechoSelecionado);
      leituraAtual = leitura;
      leitura.voice = voz;
      leitura.lang = voz.lang;
      botaoParar.disabled = false;
      estadoLeitura.textContent = "Lendo trecho selecionado.";
      function terminar(mensagem) {
        if (leituraAtual !== leitura) return;
        leituraAtual = null;
        botaoParar.disabled = true;
        estadoLeitura.textContent = mensagem;
      }
      leitura.onend = () => terminar("Leitura concluída.");
      leitura.onerror = () => terminar("Não foi possível ler o trecho selecionado.");
      sintetizador.speak(leitura);
    };
    botaoParar.onclick = pararLeitura;
  }
  let returnFocus = null;
  acionador.addEventListener("click", () => {
    returnFocus = document.activeElement;
    trechoSelecionado = window.getSelection()?.toString().trim() || "";
    estadoLeitura.textContent = "";
    painel.showModal();
    $("inclusion-close").focus();
  });
  $("inclusion-close").onclick = () => painel.close();
  painel.addEventListener("close", () => {
    pararLeitura();
    trechoSelecionado = "";
    if (returnFocus?.isConnected) returnFocus.focus();
  });
  painel.addEventListener("click", (evento) => {
    if (evento.target === painel) {
      const r = painel.getBoundingClientRect();
      if (
        evento.clientX < r.left ||
        evento.clientX > r.right ||
        evento.clientY < r.top ||
        evento.clientY > r.bottom
      )
        painel.close();
    }
  });
  const original = new Map();
  let resizeTimer = 0;
  function resizeText() {
    raiz.setAttribute("data-a11y-measuring", "true");
    for (const [el, estilo] of original) {
      if (!el.isConnected) {
        original.delete(el);
        continue;
      }
      if (estilo.value) el.style.setProperty("font-size", estilo.value, estilo.priority);
      else el.style.removeProperty("font-size");
    }
    if (preferencias.scale === 100) {
      void raiz.offsetHeight;
      raiz.removeAttribute("data-a11y-measuring");
      return;
    }
    const nos = [
      ...document.querySelectorAll(
        ":is(.page,.aq-overlay,.modal-overlay,.aq-confirm-ov,dialog:not(#inclusion-panel)) :is(h1,h2,h3,h4,p,span,small,strong,a,button,label,input,textarea,select,li,dt,dd,th,td,summary,legend)",
      ),
    ].filter((el) => !el.closest("#heatmap,#map,[vw],.gm-style,svg"));
    const sizes = nos.map((el) => parseFloat(getComputedStyle(el).fontSize));
    nos.forEach((el, i) => {
      if (!Number.isFinite(sizes[i])) return;
      if (!original.has(el))
        original.set(el, {
          value: el.style.getPropertyValue("font-size"),
          priority: el.style.getPropertyPriority("font-size"),
        });
      el.style.setProperty("font-size", (sizes[i] * preferencias.scale) / 100 + "px", "important");
    });
    void raiz.offsetHeight;
    raiz.removeAttribute("data-a11y-measuring");
  }
  function aplicar(speak = false) {
    raiz.style.setProperty("--a11y-scale", String(preferencias.scale / 100));
    for (const k of ["contrast", "spacing", "links", "motion", "alvos"]) {
      raiz.setAttribute("data-a11y-" + k, String(preferencias[k]));
      painel.querySelector(`[data-preference="${k}"]`).checked = preferencias[k];
    }
    $("inclusion-size").value = preferencias.scale + "%";
    $("inclusion-smaller").disabled = preferencias.scale === 100;
    $("inclusion-larger").disabled = preferencias.scale === 200;
    resizeText();
    try {
      localStorage.setItem(chave, JSON.stringify(preferencias));
    } catch {}
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("aq-panel-visible"));
    if (speak)
      announce.textContent =
        "Preferências de acessibilidade atualizadas. Tamanho dos textos: " +
        preferencias.scale +
        " por cento.";
  }
  painel.querySelectorAll("[data-preference]").forEach(
    (campo) =>
      (campo.onchange = () => {
        preferencias[campo.dataset.preference] = campo.checked;
        aplicar(true);
      }),
  );
  $("inclusion-smaller").onclick = () => {
    preferencias.scale = Math.max(100, preferencias.scale - 25);
    aplicar(true);
  };
  $("inclusion-larger").onclick = () => {
    preferencias.scale = Math.min(200, preferencias.scale + 25);
    aplicar(true);
  };
  $("inclusion-reset").onclick = () => {
    preferencias = {
      ...padrao,
    };
    aplicar(true);
  };
  aplicar();
  // Aplica o tamanho também aos elementos adicionados depois que a página abre.
  window.addEventListener("resize", () => {
    if (preferencias.scale === 100) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeText, 120);
  });
  new MutationObserver((registros) => {
    if (
      preferencias.scale === 100 ||
      !registros.some((r) => !r.target.closest?.("#inclusion-panel,[vw]"))
    )
      return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeText, 120);
  }).observe(document.body, {
    subtree: true,
    childList: true,
  });
  let librasTimer = 0;
  function loadLibras() {
    if (window.VLibras?.Widget) {
      startLibras();
      return;
    }
    clearTimeout(librasTimer);
    const anterior = document.getElementById("inclusion-vlibras-script");
    if (anterior?.dataset.loading === "true") return;
    anterior?.remove();
    $("inclusion-libras-status").textContent = "Carregando VLibras…";
    $("inclusion-libras-retry").hidden = true;
    const script = document.createElement("script");
    script.id = "inclusion-vlibras-script";
    script.dataset.loading = "true";
    script.async = true;
    script.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
    script.onload = () => {
      clearTimeout(librasTimer);
      script.dataset.loading = "false";
      startLibras();
    };
    script.onerror = () => {
      clearTimeout(librasTimer);
      script.dataset.loading = "false";
      librasError();
    };
    document.head.append(script);
    librasTimer = setTimeout(() => {
      if (!widgetStarted) {
        script.dataset.loading = "false";
        librasError();
      }
    }, 15000);
  }
  let widgetStarted = false;
  /* No celular, o botão do VLibras fica no meio da lateral direita e cobre textos
     (por exemplo, o "193" do aviso de emergência). Ele é desenhado dentro do shadow
     DOM aberto do plugin, então a regra precisa ser colocada lá: em telas estreitas,
     o botão vai para o canto inferior direito (o de acessibilidade fica no esquerdo). */
  function ajustarBotaoLibras(tentativas = 0) {
    const raiz = document.getElementById("vlibras-access-wrapper")?.shadowRoot;
    if (!raiz) {
      if (tentativas < 40) setTimeout(() => ajustarBotaoLibras(tentativas + 1), 250);
      return;
    }
    if (raiz.getElementById("aq-libras-celular")) return;
    const estilo = document.createElement("style");
    estilo.id = "aq-libras-celular";
    estilo.textContent = "@media (max-width: 640px) { #vlibras-access { top: auto !important; bottom: 10px !important; } }";
    raiz.append(estilo);
  }
  function librasError() {
    $("inclusion-libras-status").textContent =
      "O VLibras não carregou. Confira a conexão com a internet e tente novamente.";
    $("inclusion-libras-retry").hidden = false;
  }
  function startLibras() {
    if (widgetStarted) return;
    try {
      if (!window.VLibras?.Widget) throw Error("VLibras indisponível");
      new window.VLibras.Widget("https://vlibras.gov.br/app");
      widgetStarted = true;
      ajustarBotaoLibras();
      $("inclusion-libras-status").textContent = "VLibras disponível na lateral direita.";
    } catch {
      librasError();
    }
  }
  const widget = document.createElement("div");
  widget.setAttribute("vw", "");
  widget.className = "enabled";
  widget.innerHTML =
    '<div vw-access-button class="active" role="button" tabindex="0" aria-label="Abrir tradutor de Libras VLibras"></div><div vw-plugin-wrapper><div class="vw-plugin-top-wrapper"></div></div>';
  document.body.append(widget);
  widget.querySelector("[vw-access-button]").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      evento.currentTarget.click();
    }
  });
  $("inclusion-libras-retry").onclick = loadLibras;
  loadLibras();
})();
