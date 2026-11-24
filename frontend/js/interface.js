/* AJUSTES */
/* Pequenos ajustes de navegação, mantendo as telas originais. */
(() => {
  const page = location.pathname.split("/").pop();
  function sessao() {
    for (const chave of ["user", "operador", "admin"]) {
      try {
        const valor = JSON.parse(localStorage.getItem(chave) || "null");
        if (valor) return valor;
      } catch {}
    }
    return null;
  }
  const usuario = sessao(),
    internal = ["admin", "bombeiro"].includes(usuario?.perfil);
  if (internal) {
    document.querySelectorAll('a[href^="denuncia.html"]').forEach((a) => (a.hidden = true));
    const formulario = document.getElementById("reportForm");
    if (formulario) {
      formulario.hidden = true;
      const box = document.createElement("section");
      box.className = "tracking-message";
      const titulo = document.createElement("h2");
      titulo.textContent = "Use seu painel de atendimento";
      const p = document.createElement("p");
      p.textContent =
        "O registro de denúncias é destinado a cidadãos. Seu perfil pode analisar e acompanhar as ocorrências.";
      const a = document.createElement("a");
      a.className = "btn btn-primary";
      a.href = usuario.perfil === "admin" ? "painel-admin.html" : "painel-bombeiro.html";
      a.textContent = "Ir para o painel";
      box.append(titulo, p, a);
      formulario.before(box);
    }
    document.addEventListener(
      "submit",
      (e) => {
        if (e.target.id === "reportForm") {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
  }
  if (page === "acompanhar.html") {
    const received = new URLSearchParams(location.search).get("enviada") === "1";
    history.replaceState(null, "", "acompanhar.html");
    if (received) {
      document.getElementById("trackingTitle").textContent = "Denúncia recebida";
      document.getElementById("trackingText").textContent =
        "Você enviou sem vincular a uma conta. A denúncia foi registrada, mas não aparecerá em Minhas denúncias. Se quiser acompanhar uma próxima ocorrência, entre antes de enviar.";
    } else
      location.replace(
        internal
          ? usuario.perfil === "admin"
            ? "painel-admin.html"
            : "painel-bombeiro.html"
          : usuario
            ? "minhas-denuncias.html"
            : "entrar.html",
      );
  }
  const tabs = [...document.querySelectorAll("[data-admin-tab]")];
  function seletor(id, focus = false) {
    if (!tabs.some((t) => t.dataset.adminTab === id)) id = "geral";
    tabs.forEach((tab) => {
      const on = tab.dataset.adminTab === id;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) tab.focus();
    });
    document.querySelectorAll("#mainNav>a").forEach((a) => {
      const href = a.getAttribute("href");
      const ativo =
        id === "geral"
          ? href === "painel-admin.html"
          : href === "#" + (id === "auditoria" ? "logs" : id);
      a.classList.toggle("active", ativo);
      if (ativo) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("aq-panel-visible"));
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => seletor(tab.dataset.adminTab);
    tab.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key))
        return;
      e.preventDefault();
      const proximo =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? tabs.length - 1
            : (i +
                (e.key === "ArrowDown"
                  ? Math.max(
                      1,
                      getComputedStyle(tab.parentElement).gridTemplateColumns.split(" ").length,
                    )
                  : e.key === "ArrowUp"
                    ? -Math.max(
                        1,
                        getComputedStyle(tab.parentElement).gridTemplateColumns.split(" ").length,
                      )
                    : e.key === "ArrowRight"
                      ? 1
                      : -1) +
                tabs.length * 2) %
              tabs.length;
      seletor(tabs[proximo].dataset.adminTab, true);
    });
  });
  const hashes = {
    ocorrencias: "operacao",
    usuarios: "usuarios",
    logs: "auditoria",
    operacao: "operacao",
    territorio: "territorio",
  };
  if (tabs.length) {
    document.querySelectorAll('a[href^="#"]').forEach((a) =>
      a.addEventListener("click", (e) => {
        const id = hashes[a.getAttribute("href").slice(1)];
        if (id) {
          e.preventDefault();
          seletor(id, true);
        }
      }),
    );
    const id = hashes[location.hash.slice(1)];
    if (id) seletor(id);
  }
})();
/* EXPERIENCIA */
/* Retornos compartilhados, resumo de validação e teclado de formulários. */
(() => {
  "use strict";

  const main = document.querySelector("main");
  if (!main) return;
  const dataNotice = document.createElement("section");
  dataNotice.className = "data-problem";
  dataNotice.hidden = true;
  dataNotice.setAttribute("role", "alert");
  main.prepend(dataNotice);
  function storageNotice() {
    const erros = window.AQServices?.errors() || [];
    if (!erros.length) return;
    dataNotice.hidden = false;
    dataNotice.replaceChildren();
    const titulo = document.createElement("h2");
    titulo.textContent = "Não foi possível acessar alguns dados";
    const p = document.createElement("p");
    p.textContent = erros[0].message;
    const tentarNovamente = document.createElement("button");
    tentarNovamente.className = "btn btn-outline";
    tentarNovamente.type = "button";
    tentarNovamente.textContent = document.getElementById("reportForm")
      ? "Voltar ao formulário"
      : "Recarregar dados";
    tentarNovamente.onclick = () => {
      const formulario = document.getElementById("reportForm");
      if (formulario) {
        formulario.querySelector('button[type="submit"]')?.focus();
      } else location.reload();
    };
    dataNotice.append(titulo, p, tentarNovamente);
  }
  window.addEventListener("aq:data-error", storageNotice);
  storageNotice();
  const connection = document.createElement("p");
  connection.className = "connection-notice";
  connection.setAttribute("role", "status");
  connection.hidden = true;
  main.prepend(connection);
  try {
    const examples = window.AQServices?.reports.list().filter((r) => r._demo) || [];
    if (examples.length) {
      const notice = document.createElement("p");
      notice.className = "connection-notice";
      notice.textContent = `Demonstração: esta base contém ${examples.length} ocorrências ilustrativas, identificadas como exemplos. Não representam atendimentos reais.`;
      main.prepend(notice);
    }
  } catch {
    storageNotice();
  }
  function network() {
    connection.hidden = navigator.onLine !== false;
    connection.textContent =
      "Você está sem conexão. Os dados locais continuam neste navegador. Mapas, busca de endereço e VLibras podem ficar indisponíveis.";
  }
  window.addEventListener("online", network);
  window.addEventListener("offline", network);
  network();
  document.querySelectorAll('input[type="email"]').forEach((el) => {
    el.autocomplete ||= el.id.toLowerCase().includes("signup") ? "email" : "email";
    el.inputMode = "email";
    el.autocapitalize = "none";
    el.spellcheck = false;
  });
  document.querySelectorAll('input[type="tel"]').forEach((el) => (el.inputMode = "tel"));
  for (const [id, valor] of Object.entries({
    city: "address-level2",
    streetName: "address-line1",
    neighborhood: "address-level3",
  })) {
    const campo = document.getElementById(id);
    if (campo) campo.autocomplete = valor;
  }
  const contact = document.getElementById("contact");
  if (contact) {
    contact.setAttribute(
      "aria-describedby",
      [contact.getAttribute("aria-describedby"), "contact-format"].filter(Boolean).join(" "),
    );
    const hint = document.createElement("small");
    hint.id = "contact-format";
    hint.className = "field-hint";
    hint.textContent = "Opcional. Informe um telefone com DDD ou e-mail, se desejar retorno.";
    contact.after(hint);
  }
  document.querySelectorAll('input[type="password"]').forEach((el) => {
    el.autocomplete = el.id.toLowerCase().includes("login") ? "current-password" : "new-password";
  });
  document.querySelectorAll("button.toggle-pass").forEach((botao) => {
    const campo = document.getElementById(botao.dataset.target);
    if (!campo) return;
    const sincronizar = () => {
      const shown = campo.type === "text";
      botao.setAttribute("aria-pressed", String(shown));
      botao.setAttribute("aria-label", shown ? "Ocultar senha" : "Mostrar senha");
    };
    sincronizar();
    new MutationObserver(sincronizar).observe(campo, {
      attributes: true,
      attributeFilter: ["type"],
    });
  });
  // Nenhum bloqueio de colagem: gerenciadores de senhas e preenchimento automático continuam disponíveis.
  const formulario = document.getElementById("reportForm");
  if (formulario) {
    const resumo = document.createElement("section");
    resumo.id = "reportErrorSummary";
    resumo.className = "form-error-summary";
    resumo.tabIndex = -1;
    resumo.hidden = true;
    resumo.setAttribute("aria-labelledby", "reportErrorTitle");
    formulario.prepend(resumo);
    function showErrors() {
      formulario.querySelectorAll("[data-summary-invalid]").forEach((el) => {
        el.removeAttribute("data-summary-invalid");
        el.setAttribute("aria-invalid", "false");
      });
      const targets = [
        ...formulario.querySelectorAll(".field.error,.chips.error,.radio-group.error"),
      ];
      const consent = document.getElementById("lgpdError");
      if (consent?.style.display === "block") targets.push(document.getElementById("lgpdConsent"));
      const media = document.getElementById("mediaError");
      if (media && (media.classList.contains("show") || media.style.display === "block"))
        targets.push(media);
      resumo.replaceChildren();
      resumo.hidden = !targets.length;
      if (!targets.length) return;
      const heading = document.createElement("h2");
      heading.id = "reportErrorTitle";
      heading.textContent = "Confira antes de enviar";
      const intro = document.createElement("p");
      intro.textContent = "Seu relato continua preenchido. Corrija os itens abaixo:";
      const lista = document.createElement("ul");
      targets.forEach((destino, indice) => {
        const campo = destino.matches("input,textarea,select,button")
          ? destino
          : destino.querySelector("input,textarea,select,button") || destino;
        campo.id ||= "report-invalid-" + indice;
        if (!campo.matches("input,textarea,select,button")) campo.tabIndex = -1;
        campo.setAttribute("aria-invalid", "true");
        campo.dataset.summaryInvalid = "true";
        const texto =
          destino.querySelector(".field-error-msg")?.textContent.trim() ||
          (destino.id === "typeChips"
            ? "Selecione o tipo de ocorrência"
            : destino.id === "riskGroup"
              ? "Informe se há risco para pessoas ou animais"
              : destino.id === "lgpdConsent"
                ? "Confirme os termos de privacidade"
                : destino.textContent.trim().slice(0, 160));
        const li = document.createElement("li"),
          ligacao = document.createElement("a");
        ligacao.href = "#" + campo.id;
        ligacao.textContent = texto || "Confira este campo";
        ligacao.onclick = (evento) => {
          evento.preventDefault();
          campo.focus();
          campo.scrollIntoView({
            block: "center",
            behavior: "auto",
          });
        };
        li.append(ligacao);
        lista.append(li);
      });
      resumo.append(heading, intro, lista);
      resumo.focus();
    }
    formulario.addEventListener("submit", () => setTimeout(showErrors, 0));
    formulario.addEventListener("reset", () => {
      resumo.hidden = true;
      resumo.replaceChildren();
    });
    // Descrição longa não exige navegar pela página inteira para alcançar o envio.
    const note = document.createElement("p");
    note.className = "form-final-note";
    note.textContent =
      "Você pode relatar por texto ou áudio. Sem GPS, informe o município e uma via ou ponto de referência. Em perigo imediato, ligue 193.";
    formulario.querySelector(".form-actions")?.before(note);
  }
  // Títulos de destinos externos deixam clara a abertura de outra aba.
  document.querySelectorAll('a[target="_blank"]').forEach((ligacao) => {
    ligacao.rel = "noopener noreferrer";
    if (!ligacao.hasAttribute("aria-label"))
      ligacao.setAttribute("aria-label", ligacao.textContent.trim() + " (abre em nova aba)");
  });
})();
