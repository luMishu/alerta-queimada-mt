/* RELATORIO DADOS */
/* Lista explícita dos campos exportáveis para cada perfil. */
window.AQReportData = (() => {
  const rotulos = {
    pendente: "Pendente",
    analise: "Em análise",
    em_andamento: "Em andamento",
    concluida: "Concluída",
    invalida: "Inválida",
    queimada: "Queimada",
    fumaca: "Fumaça densa",
    "fogo-controlado": "Fogo controlado",
    pequeno: "Pequeno",
    medio: "Médio",
    grande: "Grande",
    "muito-grande": "Muito grande",
    sim: "Sim",
    nao: "Não",
    "nao-sei": "Não sei",
    facil: "Fácil acesso",
    moderado: "Acesso moderado",
    dificil: "Difícil acesso",
    "apenas-a-pe": "Apenas a pé",
    ativo: "Fogo ativo",
    controlado: "Controlado",
    extinto: "Extinto",
  };
  const rotulo = (v) => rotulos[v] || v || "Não informado";
  const dateKey = (valor) => {
    if (valor == null || valor === "") return "";
    const d = new Date(valor);
    if (!Number.isFinite(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const localidade = (r) => window.AQ?.localidade?.(r.endereco || {});
  const colunas = [
    {
      id: "protocolo",
      title: "Protocolo",
      default: true,
      get: (r) => r.protocolo,
    },
    {
      id: "data",
      title: "Data de registro",
      default: true,
      get: (r) => dateKey(r.criadaEm),
    },
    {
      id: "status",
      title: "Status",
      default: true,
      get: (r) => rotulo(r.status),
    },
    {
      id: "tipo",
      title: "Tipo de ocorrência",
      default: true,
      get: (r) => rotulo(r.tipo),
    },
    {
      id: "gravidade",
      title: "Gravidade",
      default: true,
      get: (r) => rotulo(r.gravidade),
    },
    {
      id: "municipio",
      title: "Município",
      default: true,
      get: (r) => (localidade(r)?.confirmada ? localidade(r).nome : r.endereco?.municipio),
    },
    {
      id: "uf",
      title: "UF",
      default: true,
      get: (r) =>
        localidade(r) ? localidade(r).uf || "Não confirmada" : r.endereco?.uf || "Não informada",
    },
    {
      id: "via",
      title: "Via / rodovia",
      get: (r) => r.endereco?.nomeVia,
    },
    {
      id: "numero",
      title: "Número / quilômetro",
      get: (r) => r.endereco?.numeroOuKm,
    },
    {
      id: "bairro",
      title: "Bairro",
      get: (r) => r.endereco?.bairro,
    },
    {
      id: "referencia",
      title: "Ponto de referência",
      get: (r) => r.endereco?.pontoReferencia,
    },
    {
      id: "latitude",
      title: "Latitude",
      get: (r) => r.endereco?.coordenadas?.latitude,
    },
    {
      id: "longitude",
      title: "Longitude",
      get: (r) => r.endereco?.coordenadas?.longitude,
    },
    {
      id: "risco",
      title: "Risco à vida",
      get: (r) =>
        r.riscoAVida === true
          ? "Sim"
          : r.riscoAVida === false
            ? "Não"
            : rotulo(r.riscoAVidaResposta),
    },
    {
      id: "acesso",
      title: "Condição de acesso",
      get: (r) => rotulo(r.acesso),
    },
    {
      id: "equipe",
      title: "Equipe no local",
      get: (r) => rotulo(r.equipeNoLocal),
    },
    {
      id: "situacao",
      title: "Situação do fogo",
      get: (r) => rotulo(r.situacao),
    },
    {
      id: "descricao",
      title: "Descrição da ocorrência",
      admin: true,
      get: (r) =>
        r.descricao || (r.audio ? "Relato por áudio disponível nos detalhes da denúncia." : ""),
    },
    {
      id: "contato",
      title: "Contato informado",
      admin: true,
      get: (r) => r.contato,
    },
    {
      id: "denunciante",
      title: "E-mail do denunciante",
      admin: true,
      get: (r) => (r.anonima ? "" : r.userEmail),
    },
    {
      id: "anonima",
      title: "Denúncia anônima",
      admin: true,
      get: (r) => (r.anonima === true ? "Sim" : r.anonima === false ? "Não" : "Não informado"),
    },
  ];
  function permitidos(perfilLocal) {
    return colunas.filter((c) => !c.admin || perfilLocal === "admin");
  }
  function filtrar(registros, f = {}) {
    if (f.start && f.end && f.start > f.end)
      throw Error("A data inicial deve ser anterior ou igual à data final.");
    return registros.filter((r) => {
      const dia = dateKey(r.criadaEm);
      const place = window.AQ?.localidade?.(r.endereco || {});
      const municipioLocal = place?.confirmada ? place.nome : r.endereco?.municipio;
      const wanted = window.AQ?.municipio?.(f.city, f.uf)?.nome || f.city;
      return (
        (!f.start || (dia && dia >= f.start)) &&
        (!f.end || (dia && dia <= f.end)) &&
        (!f.uf || place?.uf === f.uf) &&
        (!f.city || ((!place || place.confirmada) && municipioLocal === wanted)) &&
        (!f.status || r.status === f.status)
      );
    });
  }
  function montar(registros, ids, perfilLocal) {
    // Revalida a lista permitida na geração, mesmo com seleção alterada no DOM.
    const selecionado = permitidos(perfilLocal).filter((c) => ids.includes(c.id));
    if (!selecionado.length) throw Error("Selecione pelo menos um campo para o relatório.");
    return [
      selecionado.map((c) => c.title),
      ...registros.map((r) => selecionado.map((c) => c.get(r) ?? "")),
    ];
  }
  function csv(linhas) {
    const cell = (valor) => {
      let v = String(valor ?? "");
      if (/^[\s]*[=+\-@]/.test(v) || /^[\t\r]/.test(v)) v = "'" + v;
      return '"' + v.replace(/"/g, '""') + '"';
    };
    return "\ufeff" + linhas.map((row) => row.map(cell).join(";")).join("\r\n");
  }
  return {
    allowed: permitidos,
    filter: filtrar,
    build: montar,
    csv,
    dateKey,
  };
})();
/* RELATORIO PDF */
/* Fichas compactas: todos os campos selecionados permanecem legíveis e completos. */
window.AQCompactPDF = (() => {
  function criar({ rows: linhas, filters: filtros = {}, perfil = "", now: agora = new Date() }) {
    if (!linhas?.[0]?.length || linhas.length < 2) throw Error("Nenhuma ocorrência para exportar.");
    if (!window.jspdf?.jsPDF) throw Error("O gerador de PDF não carregou. Recarregue a página.");
    const doc = new window.jspdf.jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
      compress: true,
      putOnlyUsedFonts: true,
    });
    const family = window.AQPDFTypography ? "LiberationSans" : "helvetica";
    if (window.AQPDFTypography) {
      for (const [estilo, bytes] of Object.entries(window.AQPDFTypography)) {
        const filename = "LiberationSans-" + estilo + ".ttf";
        doc.addFileToVFS(filename, bytes);
        doc.addFont(filename, family, estilo);
      }
    }
    const W = doc.internal.pageSize.getWidth(),
      H = doc.internal.pageSize.getHeight(),
      margin = 12,
      bottom = H - 15,
      usable = W - 2 * margin;
    const stamp = agora.toLocaleString("pt-BR"),
      rotulos = linhas[0].map(String),
      statusLabels = {
        pendente: "Pendente",
        analise: "Em análise",
        em_andamento: "Em andamento",
        concluida: "Concluída",
        invalida: "Inválida",
      };
    function heading() {
      doc.setTextColor(35, 28, 20);
      doc.setFont(family, "bold");
      doc.setFontSize(15);
      doc.text("Relatório de ocorrências", margin, 16);
      doc.setFont(family, "normal");
      doc.setFontSize(8);
      doc.setTextColor(95, 88, 80);
      doc.text("ALERTA QUEIMADA MT  /  " + stamp, margin, 22);
      const texto = `Período: ${filtros.start || "todos"} a ${filtros.end || "hoje"}  |  UF: ${filtros.uf || "todas"}  |  Município: ${filtros.city || "todos"}  |  Status: ${statusLabels[filtros.status] || "todos"}`;
      const lines = doc.splitTextToSize(texto, usable);
      doc.text(lines, margin, 28, {
        lineHeightFactor: 1.15,
      });
      const y = 31 + lines.length * 3.25;
      doc.setDrawColor(208, 198, 184);
      doc.setLineWidth(0.25);
      doc.line(margin, y, W - margin, y);
      return y + 5;
    }
    let y = heading();
    const freshY = y,
      capacity = bottom - freshY;
    const newPage = () => {
      doc.addPage();
      y = heading();
    };
    function plan(valores, colunas, font) {
      const gap = 3,
        padding = 2,
        cellWidth = (usable - (colunas - 1) * gap) / colunas,
        labelFont = 7.2,
        labelLine = 3,
        valueLine = font * 0.35278 * 1.22;
      const cells = valores.map((valor, indice) => {
        doc.setFont(family, "bold");
        doc.setFontSize(labelFont);
        const rotulo = doc.splitTextToSize(rotulos[indice], cellWidth - padding * 2);
        doc.setFont(family, "normal");
        doc.setFontSize(font);
        const lines = doc.splitTextToSize(
          valor == null || valor === "" ? "—" : String(valor),
          cellWidth - padding * 2,
        );
        return {
          label: rotulo,
          lines,
          height: padding * 2 + rotulo.length * labelLine + 1 + lines.length * valueLine,
        };
      });
      // Partição contígua equilibra a altura das colunas, sem desperdiçar
      // uma linha inteira quando apenas um campo tem texto mais longo.
      const n = cells.length,
        k = Math.min(colunas, n),
        prefix = [0];
      cells.forEach((c) => prefix.push(prefix.at(-1) + c.height + 1));
      const costs = Array.from(
          {
            length: n + 1,
          },
          () => Array(k + 1).fill(Infinity),
        ),
        cuts = Array.from(
          {
            length: n + 1,
          },
          () => Array(k + 1).fill(0),
        );
      costs[0][0] = 0;
      for (let fim = 1; fim <= n; fim++)
        for (let col = 1; col <= Math.min(k, fim); col++)
          for (let begin = col - 1; begin < fim; begin++) {
            const cost = Math.max(costs[begin][col - 1], prefix[fim] - prefix[begin]);
            if (cost < costs[fim][col]) {
              costs[fim][col] = cost;
              cuts[fim][col] = begin;
            }
          }
      const grupos = [];
      let fim = n;
      for (let col = k; col > 0; col--) {
        const begin = cuts[fim][col];
        grupos.unshift({
          cells: cells.slice(begin, fim),
          height: prefix[fim] - prefix[begin],
        });
        fim = begin;
      }
      return {
        groups: grupos,
        columns: k,
        font,
        labelFont,
        labelLine,
        valueLine,
        gap,
        padding,
        cellWidth,
        height: 7 + costs[n][k],
      };
    }
    function desenhar(plan, number) {
      doc.setFont(family, "bold");
      doc.setFontSize(9);
      doc.setTextColor(165, 65, 30);
      doc.text(`OCORRÊNCIA ${String(number).padStart(2, "0")}`, margin, y + 3);
      y += 7;
      const top = y;
      plan.groups.forEach((grupo, indice) => {
        const x = margin + indice * (plan.cellWidth + plan.gap);
        let cellY = top;
        for (const cell of grupo.cells) {
          doc.setFillColor(248, 246, 242);
          doc.rect(x, cellY, plan.cellWidth, cell.height, "F");
          doc.setTextColor(105, 96, 84);
          doc.setFont(family, "bold");
          doc.setFontSize(plan.labelFont);
          doc.text(cell.label, x + plan.padding, cellY + plan.padding + 2.4, {
            lineHeightFactor: 1.18,
          });
          doc.setTextColor(35, 28, 20);
          doc.setFont(family, "normal");
          doc.setFontSize(plan.font);
          doc.text(
            cell.lines,
            x + plan.padding,
            cellY + plan.padding + cell.label.length * plan.labelLine + 1 + plan.valueLine * 0.8,
            {
              lineHeightFactor: 1.22,
            },
          );
          cellY += cell.height + 1;
        }
      });
      y = top + Math.max(...plan.groups.map((g) => g.height)) + 4;
    }
    // Apenas textos excepcionalmente extensos recebem continuação; não se corta conteúdo.
    function longRecord(valores, number) {
      if (y !== freshY) newPage();
      doc.setFont(family, "bold");
      doc.setFontSize(9);
      doc.text("OCORRÊNCIA " + number, margin, y + 3);
      y += 8;
      valores.forEach((valor, indice) => {
        doc.setFont(family, "normal");
        doc.setFontSize(10);
        let lines = doc.splitTextToSize(
            valor == null || valor === "" ? "—" : String(valor),
            usable - 4,
          ),
          continued = false;
        while (lines.length) {
          if (bottom - y < 17) newPage();
          doc.setFont(family, "bold");
          doc.setFontSize(8);
          doc.setTextColor(105, 96, 84);
          doc.text(rotulos[indice] + (continued ? " (continuação)" : ""), margin, y + 3);
          y += 7;
          const quantidade = Math.max(1, Math.floor((bottom - y - 3) / 4.4));
          const part = lines.splice(0, quantidade);
          doc.setFont(family, "normal");
          doc.setFontSize(10);
          doc.setTextColor(35, 28, 20);
          doc.text(part, margin + 2, y + 3, {
            lineHeightFactor: 1.22,
          });
          y += part.length * 4.4 + 5;
          if (lines.length) {
            newPage();
            continued = true;
          }
        }
      });
    }
    linhas.slice(1).forEach((valores, indice) => {
      let selecionado = null;
      for (const font of [10, 9.5, 9]) {
        for (const colunas of valores.length > 8 ? [2, 3] : [2, 1]) {
          const option = plan(valores, colunas, font);
          if (option.height <= capacity) {
            selecionado = option;
            break;
          }
        }
        if (selecionado) break;
      }
      if (selecionado) {
        if (y + selecionado.height > bottom) newPage();
        desenhar(selecionado, indice + 1);
      } else longRecord(valores, indice + 1);
    });
    const pages = doc.internal.getNumberOfPages();
    for (let n = 1; n <= pages; n++) {
      doc.setPage(n);
      doc.setDrawColor(208, 198, 184);
      doc.line(margin, H - 12, W - margin, H - 12);
      doc.setFont(family, "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(95, 88, 80);
      doc.text(
        `${linhas.length - 1} ocorrência(s) · ${rotulos.length} campo(s) · ${perfil === "admin" ? "Administrador" : "Bombeiro"}`,
        margin,
        H - 7,
      );
      doc.text(`Página ${n} de ${pages}`, W - margin, H - 7, {
        align: "right",
      });
    }
    doc.setProperties({
      title: "Relatório de ocorrências",
      subject: "Campos selecionados por ocorrência",
      creator: "Alerta Queimada MT",
    });
    return doc;
  }
  return {
    create: criar,
  };
})();
/* RELATORIOS */
/* O botão original abre a configuração; nenhum arquivo é baixado ao abrir. */
(() => {
  const janela = document.getElementById("reportDialog"),
    acionador = document.getElementById("exportBtn");
  if (!janela || !acionador || !window.AQReportData) return;
  const api = window.AQReportData,
    $ = (id) => document.getElementById(id);
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  function ler(chave, fallback) {
    try {
      return JSON.parse(localStorage.getItem(chave) || "null") ?? fallback;
    } catch {
      return fallback;
    }
  }
  function perfilLocal() {
    const modo = document.body.dataset.reportRole;
    const sessao =
      modo === "admin" ? ler("admin", null) : ler("operador", null) || ler("admin", null);
    if (!sessao || sessao.ativo === false) return null;
    const lista = ler("internal_users", []);
    const recente = Array.isArray(lista)
      ? lista.find(
          (u) => (sessao.id && u.id === sessao.id) || (sessao.email && u.email === sessao.email),
        )
      : null;
    if (Array.isArray(lista) && lista.length && (!recente || recente.ativo === false)) return null;
    const perfilAtual = recente?.perfil || sessao.perfil;
    if (modo === "admin") return perfilAtual === "admin" ? "admin" : null;
    return ["admin", "bombeiro"].includes(perfilAtual) ? "bombeiro" : null;
  }
  function registros() {
    const itens = ler("reports", []);
    return Array.isArray(itens) ? itens : [];
  }
  const filtros = () => ({
    start: $("reportStart").value,
    end: $("reportEnd").value,
    uf: $("reportUF").value,
    city: $("reportCity").value,
    status: $("reportStatus").value,
  });
  const selecionado = () =>
    [...janela.querySelectorAll('input[name="reportColumn"]:checked')].map((c) => c.value);
  let configuredRole = null;
  function configure(atual) {
    configuredRole = atual;
    $("reportRoleNote").textContent =
      atual === "admin"
        ? "Administrador: campos operacionais e administrativos disponíveis."
        : "Bombeiro: apenas campos operacionais. Contatos e identificação do denunciante são exclusivos do administrador.";
    $("reportColumns").innerHTML = api
      .allowed(atual)
      .map(
        (c) =>
          `<label class="report-column"><input type="checkbox" name="reportColumn" value="${c.id}" ${c.default ? "checked" : ""}> <span>${esc(c.title)}${c.admin ? " <small>Administrativo</small>" : ""}</span></label>`,
      )
      .join("");
  }
  function montar() {
    syncLocationFilters();
    const atual = perfilLocal();
    if (!atual) throw Error("Sua sessão não tem permissão para gerar este relatório.");
    if (atual !== configuredRole) {
      configure(atual);
      throw Error("Seu perfil foi atualizado. Revise os campos do relatório.");
    }
    const linhas = api.filter(scopedRecords(), filtros());
    return api.build(linhas, selecionado(), atual);
  }
  function conferir() {
    try {
      const linhas = montar();
      $("reportError").textContent = "";
      $("reportSummary").textContent =
        `${linhas.length - 1} ocorrência(s) • ${linhas[0].length} campo(s) selecionado(s).`;
      $("reportDownload").disabled = linhas.length === 1;
      $("reportPdf").disabled = linhas.length === 1;
    } catch (e) {
      $("reportError").textContent = e.message;
      $("reportSummary").textContent = "";
      $("reportDownload").disabled = true;
      $("reportPdf").disabled = true;
    }
  }
  const location = (denuncia) => AQ.localidade(denuncia.endereco || {});
  function scopedRecords() {
    const uf = $("reportUF").value;
    return registros()
      .filter((denuncia) => !uf || location(denuncia).uf === uf)
      .map((denuncia) => {
        const place = location(denuncia);
        return place.confirmada
          ? {
              ...denuncia,
              endereco: {
                ...denuncia.endereco,
                municipio: place.nome,
                uf: place.uf,
                codigoIbge: place.codigoIbge,
              },
            }
          : denuncia;
      });
  }
  function fillCities(keep = true) {
    AQ.preencherMunicipiosSelect($("reportCity"), $("reportUF").value, {
      selected: keep ? $("reportCity").value : "",
    });
  }
  function syncLocationFilters() {
    const uf = $("reportUF").value,
      municipioLocal = $("reportCity");
    if (
      municipioLocal.dataset.ufCatalogo !== uf ||
      (municipioLocal.value && !AQ.municipio(municipioLocal.value, uf))
    )
      fillCities(false);
  }
  function refreshLocation() {
    syncLocationFilters();
    explainLocations();
    conferir();
  }
  AQ.preencherUF($("reportUF"), {
    allLabel: "Todas as UFs",
  });
  const locationNote = document.createElement("p");
  locationNote.id = "reportLocationNote";
  locationNote.className = "analysis-note";
  locationNote.setAttribute("role", "status");
  $("reportCity").closest("label").after(locationNote);
  function explainLocations() {
    const pendenteLocal = registros().filter((r) => location(r).inconsistente).length;
    locationNote.textContent =
      ($("reportUF").value
        ? "A lista contém somente municípios oficiais de " +
          $("reportUF").value +
          ". Municípios sem ocorrências podem retornar zero resultados."
        : "Selecione a UF para escolher um município, ou mantenha todas as UFs para o relatório geral.") +
      (pendenteLocal
        ? ` ${pendenteLocal} registro(s) com município/UF não confirmados ficam fora dos filtros específicos e permanecem disponíveis no relatório geral.`
        : "");
  }
  function abrir(evento) {
    evento?.preventDefault();
    const atual = perfilLocal();
    if (!atual) {
      if (typeof showToast === "function")
        showToast("Entre com um perfil autorizado para exportar relatórios.");
      return;
    }
    configure(atual);
    fillCities();
    explainLocations();
    conferir();
    janela.showModal();
  }
  acionador.addEventListener("click", abrir);
  document
    .querySelectorAll("[data-open-report]")
    .forEach((botao) => botao.addEventListener("click", abrir));
  $("reportClose").addEventListener("click", () => janela.close());
  janela.addEventListener("close", () => acionador.focus());
  $("reportUF").addEventListener("input", refreshLocation);
  janela.addEventListener("change", (evento) => {
    if (evento.target.id === "reportUF") refreshLocation();
    else conferir();
  });
  window.addEventListener("pageshow", () => {
    if (janela.open) refreshLocation();
  });
  window.addEventListener("storage", (evento) => {
    if (
      janela.open &&
      ["reports", "internal_users", "admin", "operador", null].includes(evento.key)
    )
      refreshLocation();
  });
  $("reportAll").addEventListener("click", () => {
    janela.querySelectorAll('input[name="reportColumn"]').forEach((c) => (c.checked = true));
    conferir();
  });
  $("reportDefault").addEventListener("click", () => {
    const atual = perfilLocal();
    if (atual) configure(atual);
    conferir();
  });
  $("reportDownload").addEventListener("click", () => {
    try {
      const linhas = montar();
      if (linhas.length === 1) throw Error("Nenhuma ocorrência para exportar.");
      const url = URL.createObjectURL(
        new Blob([api.csv(linhas)], {
          type: "text/csv;charset=utf-8",
        }),
      );
      const ligacao = document.createElement("a");
      ligacao.href = url;
      ligacao.download = `ocorrencias-${api.dateKey(Date.now())}.csv`;
      ligacao.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $("reportError").textContent = "";
      $("reportSummary").textContent =
        `Relatório exportado: ${linhas.length - 1} ocorrência(s), com os campos selecionados.`;
    } catch (e) {
      $("reportError").textContent = e.message;
      conferir();
    }
  });
  $("reportPdf").addEventListener("click", () => {
    const botao = $("reportPdf");
    botao.disabled = true;
    try {
      const linhas = montar();
      if (linhas.length < 2) throw Error("Nenhuma ocorrência para exportar.");
      if (!window.jspdf?.jsPDF)
        throw Error("Não foi possível carregar o gerador de PDF. Recarregue a página.");
      const doc = window.AQCompactPDF.create({
        rows: linhas,
        filters: filtros(),
        perfil: perfilLocal(),
      });
      doc.save("ocorrencias-" + api.dateKey(Date.now()) + ".pdf");
      $("reportError").textContent = "";
      $("reportSummary").textContent =
        `PDF gerado: ${doc.internal.getNumberOfPages()} página(s), com todos os campos selecionados.`;
    } catch (erro) {
      $("reportError").textContent = erro.message;
    } finally {
      try {
        botao.disabled = montar().length < 2;
      } catch {
        botao.disabled = true;
      }
    }
  });
  window.addEventListener("storage", () => {
    if (janela.open) conferir();
  });
})();
