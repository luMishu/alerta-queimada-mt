/* Consulta pública de CEP. Não exige backend e mantém a edição manual disponível. */
(() => {
  "use strict";

  const cep = document.getElementById("signupCep"),
    uf = document.getElementById("signupUf"),
    municipioLocal = document.getElementById("signupCity"),
    proximo = document.getElementById("signupNext");
  if (!cep || !uf || !municipioLocal || !window.AQ) return;
  const numeros = (valor) => String(valor || "").replace(/\D/g, "");
  const campoAtual = cep.closest(".field"),
    erroLocal = campoAtual?.querySelector(".field-error-msg");
  const situacao = document.createElement("p");
  situacao.id = "signupCepStatus";
  situacao.className = "field-hint cep-status";
  situacao.setAttribute("role", "status");
  situacao.setAttribute("aria-live", "polite");
  const feedback = document.createElement("div");
  feedback.className = "cep-feedback";
  uf.closest(".field").after(feedback);
  feedback.append(situacao);
  const applyButton = document.createElement("button");
  applyButton.type = "button";
  applyButton.className = "cep-apply";
  applyButton.hidden = true;
  applyButton.textContent = "Usar município deste CEP";
  feedback.append(applyButton);
  cep.setAttribute(
    "aria-describedby",
    [cep.getAttribute("aria-describedby"), situacao.id].filter(Boolean).join(" "),
  );
  cep.maxLength = 9;
  let temporizador = 0,
    controlador = null,
    sequence = 0,
    revision = 0,
    applying = false,
    pendente = null,
    lastCode = "",
    currentCode = "",
    queryRevision = 0,
    resume = null;
  const memoria = new Map();
  const manualEdit = () => {
    if (!applying) revision++;
  };
  uf.addEventListener("input", manualEdit);
  uf.addEventListener("change", manualEdit);
  municipioLocal.addEventListener("input", manualEdit);
  function busy(valor) {
    cep.setAttribute("aria-busy", String(valor));
    if (proximo) {
      proximo.disabled = valor;
      proximo.setAttribute("aria-busy", String(valor));
    }
  }
  function clearError() {
    cep.setCustomValidity("");
    cep.removeAttribute("data-cep-invalid");
    campoAtual?.classList.remove("error");
    cep.setAttribute("aria-invalid", "false");
    if (erroLocal) erroLocal.textContent = "CEP deve ter 8 dígitos.";
  }
  function aplicar(place) {
    applying = true;
    try {
      AQ.definirLocalidade(uf, municipioLocal, {
        municipio: place.nome,
        uf: place.uf,
        codigoIbge: place.id,
      });
      municipioLocal.closest(".field")?.classList.remove("error");
      uf.dispatchEvent(
        new CustomEvent("aq:cep-filled", {
          bubbles: true,
        }),
      );
      municipioLocal.dispatchEvent(
        new Event("change", {
          bubbles: true,
        }),
      );
    } finally {
      applying = false;
    }
    situacao.textContent = `CEP localizado: ${place.nome} / ${place.uf}. Você pode ajustar a localização.`;
    applyButton.hidden = true;
    pendente = null;
  }
  function aceitar(dados, codigo, startRevision) {
    if (numeros(cep.value) !== codigo) return;
    if (dados.erro) {
      lastCode = codigo;
      cep.dataset.cepInvalid = "true";
      cep.setCustomValidity("CEP não encontrado. Confira ou remova o CEP, que é opcional.");
      cep.setAttribute("aria-invalid", "true");
      campoAtual?.classList.add("error");
      if (erroLocal) erroLocal.textContent = cep.validationMessage;
      situacao.textContent =
        "Não encontramos esse CEP. Confira os números ou deixe o CEP em branco e selecione a localização manualmente.";
      return;
    }
    if (dados.cep && numeros(dados.cep) !== codigo) throw Error("Resposta de CEP divergente");
    const place = AQ.localidade({
      municipio: dados.localidade,
      uf: dados.uf,
      codigoIbge: dados.ibge,
    });
    if (!place.confirmada) throw Error("Município não confirmado na base oficial");
    memoria.set(codigo, dados);
    lastCode = codigo;
    if (revision !== startRevision) {
      pendente = {
        code: codigo,
        place: place.municipio,
      };
      applyButton.hidden = false;
      situacao.textContent = `CEP encontrado em ${place.nome} / ${place.uf}. Como você editou a localização durante a consulta, mantivemos sua escolha.`;
      return;
    }
    aplicar(place.municipio);
  }
  async function consultar(codigo, comprovanteAtual, startRevision) {
    if (comprovanteAtual !== sequence || numeros(cep.value) !== codigo) return;
    situacao.textContent = "Consultando o CEP…";
    controlador = new AbortController();
    const currentController = controlador;
    const tempoLimite = setTimeout(() => currentController.abort(), 7000);
    try {
      if (memoria.has(codigo)) {
        aceitar(memoria.get(codigo), codigo, startRevision);
        return;
      }
      const resposta = await fetch(`https://viacep.com.br/ws/${codigo}/json/`, {
        signal: currentController.signal,
        headers: {
          Accept: "application/json",
        },
        referrerPolicy: "no-referrer",
      });
      if (!resposta.ok) throw Error("Consulta indisponível");
      const dados = await resposta.json();
      if (comprovanteAtual !== sequence || numeros(cep.value) !== codigo) return;
      aceitar(dados, codigo, startRevision);
    } catch (erroLocal) {
      if (comprovanteAtual === sequence && numeros(cep.value) === codigo)
        situacao.textContent =
          "Não foi possível consultar o CEP agora. Selecione a UF e o município manualmente; o cadastro continua disponível.";
    } finally {
      clearTimeout(tempoLimite);
      if (comprovanteAtual === sequence) {
        controlador = null;
        busy(false);
      }
    }
  }
  function agendar(immediate = false, startRevision = revision) {
    clearTimeout(temporizador);
    controlador?.abort();
    controlador = null;
    const comprovanteAtual = ++sequence;
    resume = null;
    pendente = null;
    applyButton.hidden = true;
    clearError();
    const codigo = numeros(cep.value);
    currentCode = codigo;
    busy(false);
    if (!codigo) {
      lastCode = "";
      situacao.textContent = "Opcional. Informe o CEP para preencher a UF e o município.";
      return;
    }
    if (codigo.length !== 8) {
      lastCode = "";
      situacao.textContent = "Digite os 8 números do CEP para consultar.";
      return;
    }
    if (codigo === lastCode && memoria.has(codigo) && !immediate) return;
    busy(true);
    situacao.textContent = "Preparando a consulta do CEP…";
    const currentRevision = startRevision;
    queryRevision = startRevision;
    temporizador = setTimeout(
      () => consultar(codigo, comprovanteAtual, currentRevision),
      immediate ? 0 : 350,
    );
  }
  cep.addEventListener("input", () => agendar());
  cep.addEventListener("change", () => {
    if (numeros(cep.value) !== currentCode) agendar(true);
  });
  window.addEventListener("pageshow", () => {
    const paused = resume;
    resume = null;
    const codigo = numeros(cep.value);
    if (codigo.length === 8 && (paused?.code === codigo || codigo !== currentCode))
      agendar(true, paused?.code === codigo ? paused.revision : revision);
  });
  cep.addEventListener("blur", () => {
    if (numeros(cep.value).length === 8 && numeros(cep.value) !== lastCode && !controlador)
      agendar(true);
  });
  applyButton.addEventListener("click", () => {
    if (pendente && numeros(cep.value) === pendente.code) aplicar(pendente.place);
  });
  window.addEventListener("pagehide", () => {
    resume =
      cep.getAttribute("aria-busy") === "true"
        ? {
            code: numeros(cep.value),
            revision: queryRevision,
          }
        : null;
    sequence++;
    clearTimeout(temporizador);
    controlador?.abort();
    controlador = null;
    busy(false);
  });
  situacao.textContent = "Opcional. Informe o CEP para preencher a UF e o município.";
  if (numeros(cep.value).length === 8) agendar(true);
})();
