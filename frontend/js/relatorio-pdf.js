/* RELATORIO PDF */
/* Tabela compacta para poucos campos, com fichas para relatórios largos. */
window.AQCompactPDF = (() => {
  function criar({ rows: linhas, filters: filtros = {}, perfil = "", now: agora = new Date(), titulo = "Relatório de ocorrências", descricao = "" }) {
    if (!linhas?.[0]?.length || linhas.length < 2) throw Error("Nenhum registro para exportar.");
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
      doc.text(titulo, margin, 16);
      doc.setFont(family, "normal");
      doc.setFontSize(8);
      doc.setTextColor(95, 88, 80);
      doc.text("ALERTA QUEIMADA MT  /  " + stamp, margin, 22);
      const texto = filtros ? `Período: ${filtros.start || "todos"} a ${filtros.end || "hoje"}  |  UF: ${filtros.uf || "todas"}  |  Município: ${filtros.city || "todos"}  |  Status: ${statusLabels[filtros.status] || "todos"}` : descricao;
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
    function tabelaCompacta() {
      const peso = rotulos.map((rotulo, i) => {
        const comprimentos = linhas.slice(1, 101).map(linha => String(linha[i] ?? "").length);
        return Math.max(10, Math.min(45, Math.max(rotulo.length, ...comprimentos)));
      });
      const total = peso.reduce((a, b) => a + b, 0);
      const larguras = peso.map(valor => usable * valor / total);
      const fonte = 9, alturaLinha = 3.8, padding = 2;
      const quebrar = (valores, estilo) => {
        doc.setFont(family, estilo);
        doc.setFontSize(fonte);
        return rotulos.map((_, i) => doc.splitTextToSize(
          valores[i] == null || valores[i] === "" ? "—" : String(valores[i]),
          larguras[i] - padding * 2
        ));
      };
      const altura = colunas => Math.max(...colunas.map(celula => celula.length)) * alturaLinha + padding * 2;
      function desenharLinha(colunas, estilo, fundo, h) {
        doc.setFillColor(...fundo);
        doc.rect(margin, y, usable, h, "F");
        doc.setTextColor(35, 28, 20);
        doc.setFont(family, estilo);
        doc.setFontSize(fonte);
        let x = margin;
        colunas.forEach((celula, i) => {
          if (celula.length) doc.text(celula, x + padding, y + padding + 2.7, {lineHeightFactor: 1.16});
          x += larguras[i];
        });
        y += h;
      }
      const cabecalho = quebrar(rotulos, "bold");
      const alturaCabecalho = altura(cabecalho);
      const desenharCabecalho = () => desenharLinha(cabecalho, "bold", [234, 225, 213], alturaCabecalho);
      const novaPaginaTabela = () => { newPage(); desenharCabecalho(); };
      desenharCabecalho();
      linhas.slice(1).forEach((valores, i) => {
        const colunas = quebrar(valores, "normal");
        const fundo = i % 2 ? [248, 246, 242] : [255, 255, 255];
        const h = altura(colunas);
        if (h <= capacity - alturaCabecalho && h > bottom - y) novaPaginaTabela();
        while (colunas.some(coluna => coluna.length)) {
          if (bottom - y < alturaLinha + padding * 2) novaPaginaTabela();
          const max = Math.max(1, Math.floor((bottom - y - padding * 2) / alturaLinha));
          const parte = colunas.map(coluna => coluna.splice(0, max));
          desenharLinha(parte, "normal", fundo, altura(parte));
        }
      });
    }

    if (rotulos.length <= 8) tabelaCompacta();
    else linhas.slice(1).forEach((valores, indice) => {
      let selecionado = null;
      for (const font of [9.5, 9]) {
        const opcoes = [3, 4].map(colunas => plan(valores, colunas, font))
          .filter(opcao => opcao.height <= capacity)
          .sort((a,b) => a.height - b.height);
        selecionado = opcoes[0];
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
        `${linhas.length - 1} registro(s) · ${rotulos.length} campo(s) · ${perfil === "admin" ? "Administrador" : "Bombeiro"}`,
        margin,
        H - 7,
      );
      doc.text(`Página ${n} de ${pages}`, W - margin, H - 7, {
        align: "right",
      });
    }
    doc.setProperties({
      title: titulo,
      subject: "Dados do relatório",
      creator: "Alerta Queimada MT",
    });
    return doc;
  }
  return {
    create: criar,
  };
})();
