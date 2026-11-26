/* Municípios oficiais locais: pesquisa, seleção por UF e validação compartilhada. */
(() => {
  "use strict";

  const AQ = window.AQ || (window.AQ = {}),
    linhas = window.AQMunicipiosIBGE || [];
  const normalizarTexto = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  const byUF = new Map(),
    indice = new Map(),
    byCode = new Map(),
    byName = new Map();
  for (const municipioLocal of linhas) {
    byCode.set(String(municipioLocal.id), municipioLocal);
    const chave = normalizarTexto(municipioLocal.nome);
    if (!byName.has(chave)) byName.set(chave, []);
    byName.get(chave).push(municipioLocal);
    if (!byUF.has(municipioLocal.uf)) byUF.set(municipioLocal.uf, []);
    byUF.get(municipioLocal.uf).push(municipioLocal);
    indice.set(municipioLocal.uf + "|" + normalizarTexto(municipioLocal.nome), municipioLocal);
  }
  AQ.cidadesPorUF = Object.fromEntries(
    [...byUF].map(([uf, lista]) => [uf, lista.map((c) => c.nome)]),
  );
  AQ.cidadesDe = (uf) =>
    (
      byUF.get(
        String(uf || "")
          .trim()
          .toUpperCase(),
      ) || []
    ).map((c) => c.nome);
  AQ.municipio = (nomeLocal, uf) => {
    if (uf)
      return indice.get(String(uf).trim().toUpperCase() + "|" + normalizarTexto(nomeLocal)) || null;
    const correspondencias = byName.get(normalizarTexto(nomeLocal)) || [];
    return correspondencias.length === 1 ? correspondencias[0] : null;
  };
  AQ.ufsMunicipios = () => [...byUF.keys()].sort();
  AQ.municipioPorCodigo = (codigo) => byCode.get(String(codigo || "").trim()) || null;
  // Resolver é somente leitura: não corrige nem regrava registros históricos.
  AQ.localidade = (address = {}) => {
    const nomeLocal = String(address.municipio || address.cidade || "").trim();
    const uf = String(address.uf || "")
      .trim()
      .toUpperCase();
    const codigo = String(address.codigoIbge || "").trim();
    const resultado = (municipioLocal, reason, partial = false) => ({
      confirmada: !!municipioLocal,
      parcial: partial,
      inconsistente: !municipioLocal && !!(nomeLocal || codigo),
      municipio: municipioLocal,
      nome: municipioLocal?.nome || nomeLocal,
      uf: municipioLocal?.uf || (partial ? uf : ""),
      codigoIbge: municipioLocal?.id || null,
      motivo: reason,
    });
    if (codigo) {
      const municipioLocal = AQ.municipioPorCodigo(codigo);
      if (!municipioLocal) return resultado(null, "codigo_desconhecido");
      if (
        (uf && uf !== municipioLocal.uf) ||
        (nomeLocal && normalizarTexto(nomeLocal) !== normalizarTexto(municipioLocal.nome))
      )
        return resultado(null, "codigo_incompativel");
      return resultado(municipioLocal, "codigo");
    }
    if (!nomeLocal)
      return resultado(
        null,
        uf && byUF.has(uf) ? "somente_uf" : "sem_municipio",
        !!uf && byUF.has(uf),
      );
    if (uf) {
      const municipioLocal = AQ.municipio(nomeLocal, uf);
      return resultado(municipioLocal, municipioLocal ? "nome_e_uf" : "nome_uf_incompativeis");
    }
    const municipioLocal = AQ.municipio(nomeLocal);
    return resultado(
      municipioLocal,
      municipioLocal ? "nome_unico" : "nome_ambiguo_ou_desconhecido",
    );
  };
  AQ.preencherUF = (
    seletor,
    { allLabel = null, selected: selecionado = seletor?.value || "", defaultUF = "" } = {},
  ) => {
    if (!seletor) return;
    seletor.replaceChildren();
    if (allLabel !== null) seletor.append(new Option(allLabel, ""));
    AQ.ufsMunicipios().forEach((uf) => seletor.append(new Option(uf, uf)));
    const valor = String(selecionado || defaultUF)
      .trim()
      .toUpperCase();
    seletor.value = byUF.has(valor)
      ? valor
      : allLabel !== null
        ? ""
        : byUF.has(defaultUF)
          ? defaultUF
          : AQ.ufsMunicipios()[0];
    seletor.aqMunicipioControl?.refresh();
  };
  AQ.preencherMunicipiosSelect = (seletor, uf, { selected: selecionado = "" } = {}) => {
    if (!seletor) return;
    const estado = String(uf || "")
      .trim()
      .toUpperCase();
    seletor.replaceChildren(
      new Option(byUF.has(estado) ? "Todos os municípios" : "Selecione a UF primeiro", ""),
    );
    for (const municipioLocal of byUF.get(estado) || []) {
      const option = new Option(municipioLocal.nome, municipioLocal.nome);
      option.dataset.codigoIbge = municipioLocal.id;
      seletor.append(option);
    }
    seletor.disabled = !byUF.has(estado);
    seletor.dataset.ufCatalogo = byUF.has(estado) ? estado : "";
    seletor.value = byUF.has(estado) ? AQ.municipio(selecionado, estado)?.nome || "" : "";
  };
  AQ.definirLocalidade = (seletor, campo, address = {}) => {
    const place = AQ.localidade(address);
    seletor.value = place.uf || "";
    campo.value = place.nome || "";
    campo.aqMunicipio?.sync(!place.confirmada);
    return place;
  };
  AQ.prefillCidades = (seletor, campo, opcoes = {}) => {
    if (!seletor || !campo) return null;
    if (campo.aqMunicipio) return campo.aqMunicipio;
    const ufField = seletor.closest(".field,.aq-f,label"),
      cityField = campo.closest(".field,.aq-f,label");
    if (
      ufField &&
      cityField &&
      ufField !== cityField &&
      ufField.parentElement === cityField.parentElement
    )
      cityField.before(ufField);
    campo.dataset.aqComboReady = "1";
    campo.removeAttribute("list");
    campo.autocomplete = "off";
    campo.setAttribute("role", "combobox");
    campo.setAttribute("aria-autocomplete", "list");
    const wrap = document.createElement("div");
    wrap.className = "municipio-combo";
    campo.before(wrap);
    wrap.append(campo);
    const lista = document.createElement("ul");
    lista.className = "municipio-options";
    lista.id = campo.id + "-options";
    lista.setAttribute("role", "listbox");
    lista.setAttribute("aria-label", "Municípios disponíveis");
    lista.hidden = true;
    wrap.append(lista);
    campo.setAttribute("aria-controls", lista.id);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "municipio-toggle";
    toggle.tabIndex = -1;
    toggle.setAttribute("aria-controls", lista.id);
    toggle.setAttribute("aria-haspopup", "listbox");
    wrap.append(toggle);
    const hint = document.createElement("p");
    hint.id = campo.id + "-hint";
    hint.className = "municipio-hint";
    hint.setAttribute("role", "status");
    if (opcoes.destinoOrientacao) opcoes.destinoOrientacao.prepend(hint);
    else wrap.after(hint);
    campo.setAttribute(
      "aria-describedby",
      [campo.getAttribute("aria-describedby"), hint.id].filter(Boolean).join(" "),
    );
    let candidates = [],
      ativo = -1,
      lastUF = seletor.value,
      internalUFChange = false;
    const estado = () =>
      String(seletor.value || "")
        .trim()
        .toUpperCase();
    const available = () => (estado() ? byUF.get(estado()) || [] : opcoes.filter ? linhas : []);
    function expanded(valor) {
      campo.setAttribute("aria-expanded", String(valor));
      toggle.setAttribute("aria-expanded", String(valor));
    }
    function atualizarBotao() {
      campo.placeholder = estado()
        ? "Pesquisar município de " + estado()
        : opcoes.filter
          ? "Pesquisar em todas as UFs"
          : "Selecione a UF primeiro";
      toggle.disabled = !available().length;
      toggle.setAttribute(
        "aria-label",
        "Mostrar municípios" +
          (estado() ? " de " + estado() : opcoes.filter ? " de todas as UFs" : ""),
      );
    }
    function fechar() {
      lista.hidden = true;
      wrap.classList.remove("opens-up");
      expanded(false);
      campo.removeAttribute("aria-activedescendant");
      ativo = -1;
    }
    function sincronizar(denuncia = false, canonicalize = true) {
      atualizarBotao();
      const municipioLocal = estado() || opcoes.filter ? AQ.municipio(campo.value, estado()) : null;
      delete campo.dataset.codigoIbge;
      if (municipioLocal) {
        if (canonicalize) campo.value = municipioLocal.nome;
        campo.dataset.codigoIbge = municipioLocal.id;
        campo.setCustomValidity("");
        campo.setAttribute("aria-invalid", "false");
        hint.textContent = "";
        return municipioLocal;
      }
      const invalid = !!campo.value.trim() && !opcoes.filter;
      campo.setCustomValidity(invalid ? "Selecione um município da lista da UF informada." : "");
      campo.setAttribute("aria-invalid", String(invalid && denuncia));
      hint.textContent =
        invalid && denuncia
          ? "Selecione um município da lista da UF informada."
          : estado()
            ? "Digite para pesquisar ou abra a lista para escolher."
            : opcoes.filter
              ? "Escolha um estado ou pesquise um município."
              : "Selecione a UF antes de escolher o município.";
      return null;
    }
    function posicionarLista() {
      if (lista.hidden) return;
      const rect = campo.getBoundingClientRect(),
        viewport = window.visualViewport;
      let top = viewport?.offsetTop || 0,
        bottom = top + (viewport?.height || innerHeight);
      for (let pai = wrap.parentElement; pai && pai !== document.body; pai = pai.parentElement) {
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(pai).overflowY)) {
          const r = pai.getBoundingClientRect();
          top = Math.max(top, r.top);
          bottom = Math.min(bottom, r.bottom);
        }
      }
      const below = bottom - rect.bottom - 8,
        above = rect.top - top - 8,
        up = below < 160 && above > below;
      wrap.classList.toggle("opens-up", up);
      lista.style.maxHeight = Math.max(72, Math.min(280, up ? above : below)) + "px";
    }
    function renderizar() {
      lista.replaceChildren();
      candidates.forEach((municipioLocal, indice) => {
        const li = document.createElement("li");
        li.id = lista.id + "-" + indice;
        li.setAttribute("role", "option");
        li.setAttribute(
          "aria-selected",
          String(
            indice === ativo ||
              (ativo < 0 &&
                normalizarTexto(municipioLocal.nome) === normalizarTexto(campo.value) &&
                (!estado() || municipioLocal.uf === estado())),
          ),
        );
        li.textContent = municipioLocal.nome + (opcoes.filter ? " / " + municipioLocal.uf : "");
        li.addEventListener("pointerdown", (evento) => evento.preventDefault());
        li.addEventListener("mousedown", (evento) => evento.preventDefault());
        li.addEventListener("click", () => choose(municipioLocal));
        lista.append(li);
      });
      if (ativo >= 0) {
        const li = lista.children[ativo];
        campo.setAttribute("aria-activedescendant", li.id);
        if (li.offsetTop < lista.scrollTop) lista.scrollTop = li.offsetTop;
        else if (li.offsetTop + li.offsetHeight > lista.scrollTop + lista.clientHeight)
          lista.scrollTop = li.offsetTop + li.offsetHeight - lista.clientHeight;
      } else campo.removeAttribute("aria-activedescendant");
    }
    function abrir(showAll = false) {
      if (lastUF !== seletor.value) {
        campo.value = "";
        lastUF = seletor.value;
        sincronizar();
      }
      atualizarBotao();
      const busca = showAll ? "" : normalizarTexto(campo.value),
        correspondencias = available().filter(
          (c) => !busca || normalizarTexto(c.nome).includes(busca),
        );
      // Por UF, mostrar a lista completa. A busca nacional é refinada para não renderizar milhares de opções.
      candidates = estado() ? correspondencias : correspondencias.slice(0, 80);
      ativo = -1;
      lista.hidden = !candidates.length;
      expanded(!lista.hidden);
      hint.textContent = correspondencias.length
        ? `${correspondencias.length} ${correspondencias.length === 1 ? "município encontrado" : "municípios encontrados"}${correspondencias.length > candidates.length ? ". Digite mais para refinar a lista" : ""}.`
        : estado()
          ? "Nenhum município encontrado. Confira a UF e a escrita."
          : opcoes.filter
            ? "Nenhum município encontrado."
            : "Selecione a UF primeiro.";
      posicionarLista();
      renderizar();
    }
    function choose(municipioLocal) {
      // Uma opção renderizada para a UF anterior nunca pode ser aceita.
      if (estado() && estado() !== municipioLocal.uf) {
        atualizar();
        abrir(true);
        return;
      }
      if (!estado()) {
        if (!opcoes.filter) return;
        if (![...seletor.options].some((option) => option.value === municipioLocal.uf)) {
          hint.textContent = "Selecione uma UF disponível antes de escolher o município.";
          fechar();
          return;
        }
        seletor.value = municipioLocal.uf;
        campo.value = municipioLocal.nome;
        lastUF = seletor.value;
        internalUFChange = true;
        try {
          seletor.dispatchEvent(
            new Event("change", {
              bubbles: true,
            }),
          );
        } finally {
          internalUFChange = false;
        }
      }
      campo.value = municipioLocal.nome;
      lastUF = seletor.value;
      sincronizar();
      fechar();
      campo.dispatchEvent(
        new Event("input", {
          bubbles: true,
        }),
      );
      fechar();
      campo.dispatchEvent(
        new Event("change", {
          bubbles: true,
        }),
      );
      sincronizar();
    }
    function atualizar({ preserveValue = false } = {}) {
      if (lastUF !== seletor.value && !preserveValue) campo.value = "";
      lastUF = seletor.value;
      fechar();
      return sincronizar();
    }
    const abrirListaDoCampo = () =>
      abrir(!campo.value.trim() || !!AQ.municipio(campo.value, estado()));
    campo.addEventListener("focus", abrirListaDoCampo);
    campo.addEventListener("click", () => {
      if (lista.hidden) abrirListaDoCampo();
    });
    campo.addEventListener("input", () => {
      sincronizar(false, false);
      abrir();
    });
    campo.addEventListener("blur", () => {
      sincronizar(true);
      fechar();
    });
    toggle.addEventListener("pointerdown", (evento) => evento.preventDefault());
    toggle.addEventListener("click", () => {
      const mostrar = lista.hidden;
      campo.focus({
        preventScroll: true,
      });
      if (mostrar) abrir(true);
      else fechar();
    });
    campo.addEventListener("keydown", (evento) => {
      if (["ArrowDown", "ArrowUp"].includes(evento.key)) {
        evento.preventDefault();
        if (lista.hidden) abrir(true);
        if (!candidates.length) return;
        ativo =
          ativo < 0
            ? evento.key === "ArrowDown"
              ? 0
              : candidates.length - 1
            : (ativo + (evento.key === "ArrowDown" ? 1 : -1) + candidates.length) %
              candidates.length;
        renderizar();
      } else if (evento.key === "Enter" && !lista.hidden) {
        evento.preventDefault();
        const exato = candidates.find(
          (c) => normalizarTexto(c.nome) === normalizarTexto(campo.value),
        );
        const municipioLocal =
          ativo >= 0
            ? candidates[ativo]
            : exato || (candidates.length === 1 ? candidates[0] : null);
        if (municipioLocal) choose(municipioLocal);
        else hint.textContent = "Use as setas para escolher um município e pressione Enter.";
      } else if (evento.key === "Escape" && !lista.hidden) {
        evento.preventDefault();
        evento.stopPropagation();
        fechar();
      } else if (evento.key === "Tab") fechar();
    });
    seletor.addEventListener("change", () => {
      if (internalUFChange) {
        lastUF = seletor.value;
        fechar();
        return;
      }
      campo.value = "";
      lastUF = seletor.value;
      sincronizar();
      fechar();
      campo.dispatchEvent(
        new Event("input", {
          bubbles: true,
        }),
      );
      fechar();
    });
    window.addEventListener("resize", posicionarLista);
    window.visualViewport?.addEventListener("resize", posicionarLista);
    document.addEventListener("scroll", posicionarLista, {
      capture: true,
      passive: true,
    });
    campo.aqMunicipio = {
      sync(denuncia = false) {
        lastUF = seletor.value;
        fechar();
        return sincronizar(denuncia);
      },
      close: fechar,
      refresh: atualizar,
      open: () => abrir(true),
      clear() {
        campo.value = "";
        lastUF = seletor.value;
        fechar();
        sincronizar();
      },
      getState: () => ({
        uf: estado(),
        value: campo.value,
        code: campo.dataset.codigoIbge || null,
        open: !lista.hidden,
        count: candidates.length,
      }),
    };
    seletor.aqMunicipioControl = campo.aqMunicipio;
    sincronizar();
    expanded(false);
    return campo.aqMunicipio;
  };
})();
