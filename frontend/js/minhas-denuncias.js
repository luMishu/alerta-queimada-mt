/* CIDADAO DADOS */
/* Interface de leitura do cidadão; preserva o formato local já utilizado. */
window.AQCitizenData = (() => {
  const statuses = {
    pendente: {
      label: "Aguardando análise",
      short: "Aguardando",
      step: 0,
    },
    analise: {
      label: "Em análise",
      short: "Em análise",
      step: 1,
    },
    em_andamento: {
      label: "Em atendimento",
      short: "Atendimento",
      step: 2,
    },
    concluida: {
      label: "Concluída",
      short: "Concluída",
      step: 3,
    },
    invalida: {
      label: "Encerrada na triagem",
      short: "Encerrada",
      step: -1,
    },
  };
  const types = {
    queimada: "Queimada",
    fumaca: "Fumaça densa",
    "fogo-controlado": "Fogo controlado",
  };
  const ler = (chave, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(chave) || "null") ?? fallback;
    } catch {
      return fallback;
    }
  };
  function sessao() {
    if (localStorage.getItem("admin") || localStorage.getItem("operador")) return null;
    const usuario = ler("user", null);
    if (!usuario || usuario.ativo === false || (usuario.perfil && usuario.perfil !== "cidadao"))
      return null;
    const usuarios = ler("users", []),
      recente = Array.isArray(usuarios)
        ? usuarios.find((u) =>
            usuario.id && u.id ? u.id === usuario.id : u.email === usuario.email,
          )
        : null;
    if (
      Array.isArray(usuarios) &&
      usuarios.length &&
      (!recente || recente.ativo === false || (recente.perfil && recente.perfil !== "cidadao"))
    )
      return null;
    const p = recente || usuario;
    return {
      id: p.id || usuario.id,
      nome: p.nome || usuario.nome,
      email: p.email || usuario.email,
      perfil: "cidadao",
      ativo: true,
    };
  }
  function carregar(usuario = sessao()) {
    const registros = window.AQServices
      ? AQServices.storage.safeList("reports")
      : ler("reports", []);
    if (!usuario || !Array.isArray(registros)) return [];
    return registros
      .filter(
        (r) =>
          r &&
          !r.anonima &&
          ((r.usuarioId && r.usuarioId === usuario.id) ||
            (r.userEmail && r.userEmail === usuario.email)),
      )
      .sort((a, b) => (b.criadaEm || 0) - (a.criadaEm || 0));
  }
  const situacao = (r) =>
    statuses[r.status] || {
      label: "Situação não informada",
      short: "Sem situação",
      step: -2,
    };
  const isClosed = (r) => ["concluida", "invalida"].includes(r.status);
  const lastUpdate = (r) =>
    Math.max(
      Number(r.criadaEm) || 0,
      ...(Array.isArray(r.historico) ? r.historico : []).map((h) => Number(h.data) || 0),
    );
  const place = (r) =>
    [r.endereco?.nomeVia, r.endereco?.numeroOuKm, r.endereco?.bairro, r.endereco?.municipio]
      .filter(Boolean)
      .join(" · ");
  function seletor(
    registros,
    { query: busca = "", status: chosen = "all", type = "", sort: ordenacao = "recent" } = {},
  ) {
    const normalizar = (s) =>
      String(s || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const q = normalizar(busca.trim());
    return registros
      .filter(
        (r) =>
          (chosen === "all" || (chosen === "encerradas" ? isClosed(r) : r.status === chosen)) &&
          (!type || r.tipo === type) &&
          (!q || normalizar([r.protocolo, r.descricao, place(r)].join(" ")).includes(q)),
      )
      .sort((a, b) =>
        ordenacao === "activity"
          ? lastUpdate(b) - lastUpdate(a)
          : (Number(b.criadaEm) || 0) - (Number(a.criadaEm) || 0),
      );
  }
  const dataLocal = (valor, full = false) => {
    if (!valor) return "Data não informada";
    const d = new Date(valor);
    return Number.isNaN(d.getTime())
      ? "Data não informada"
      : d.toLocaleString(
          "pt-BR",
          full
            ? {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }
            : {
                day: "2-digit",
                month: "short",
                year: "numeric",
              },
        );
  };
  function mapLink(r) {
    const c = r.endereco?.coordenadas;
    const q =
      c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)
        ? c.latitude + "," + c.longitude
        : place(r);
    return q ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q) : null;
  }
  function journey(denuncia) {
    const codes = ["pendente", "analise", "em_andamento", "concluida"];
    const atual = codes.indexOf(denuncia.status);
    const events = Array.isArray(denuncia.historico) ? denuncia.historico : [];
    return codes.map((codigo, indice) => {
      const evento = events.find((e) => e.status === codigo);
      const raw = evento?.data || (codigo === "pendente" ? denuncia.criadaEm : null);
      const recorded = raw && Number.isFinite(new Date(raw).getTime()) ? raw : null;
      return {
        code: codigo,
        label: ["Recebida", "Em análise", "Em atendimento", "Concluída"][indice],
        current: codigo === denuncia.status,
        recorded: !!recorded,
        date: recorded || null,
        note:
          codigo === denuncia.status
            ? "Etapa atual"
            : recorded
              ? "Registrada no histórico"
              : atual >= 0 && indice < atual
                ? "Sem registro desta etapa"
                : "Ainda sem atualização",
      };
    });
  }
  return {
    journey,
    session: sessao,
    load: carregar,
    status: situacao,
    isClosed,
    lastUpdate,
    place,
    select: seletor,
    date: dataLocal,
    mapLink,
    types,
  };
})();
/* CIDADAO VUE */
/* Vue 3: acompanhamento reativo, filtros, lista/cronologia e detalhes acessíveis. */
(() => {
  "use strict";

  const raiz = document.getElementById("citizenApp");
  if (!raiz) return;
  const loadMessage = document.getElementById("citizenLoading");
  if (!window.Vue || !window.AQCitizenData) {
    if (loadMessage)
      loadMessage.textContent =
        "Não foi possível carregar o painel. Confira a pasta bibliotecas/vue e recarregue a página.";
    return;
  }
  const { createApp, ref, computed, watch, nextTick, onMounted, onBeforeUnmount, h } = Vue,
    D = AQCitizenData;
  const paths = {
    search: ["M21 21l-5.2-5.2", "M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0"],
    arrow: ["M6 18 18 6", "M6 6h12v12"],
    plus: ["M12 5v14", "M5 12h14"],
    audio: ["M3 10v4", "M7 6v12", "M11 3v18", "M15 7v10", "M19 9v6", "M23 11v2"],
    pin: ["M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0", "M12 10h.01"],
    refresh: [
      "M20 7v5h-5",
      "M4 17v-5h5",
      "M6.1 7a7 7 0 0 1 11.6-2L20 8",
      "M4 16l2.3 3A7 7 0 0 0 18 17",
    ],
    close: ["M6 6l12 12", "M18 6 6 18"],
    list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h.01", "M3 12h.01", "M3 18h.01"],
    timeline: ["M5 3v18", "M5 6h14", "M5 12h10", "M5 18h14"],
  };
  const AppIcon = {
    props: ["name"],
    render() {
      return h(
        "svg",
        {
          viewBox: "0 0 24 24",
          width: 18,
          height: 18,
          fill: "none",
          stroke: "currentColor",
          "stroke-width": 1.6,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "aria-hidden": "true",
        },
        (paths[this.name] || paths.arrow).map((d) =>
          h("path", {
            d,
          }),
        ),
      );
    },
  };
  const Journey = {
    props: ["report"],
    setup(props) {
      return {
        steps: computed(() => D.journey(props.report)),
        status: computed(() => D.status(props.report)),
        date: D.date,
      };
    },
    template: `<ol v-if="status.step>=0" class="report-journey" aria-label="Andamento da denúncia"><li v-for="step in steps" :key="step.code" :class="{done:step.recorded&&!step.current,current:step.current}" :aria-current="step.current?'step':undefined"><i aria-hidden="true"></i><strong>{{ step.label }}</strong><small>{{ step.note }}</small><time v-if="step.date">{{ date(step.date,true) }}</time></li></ol><p v-else-if="status.step===-1" class="closed-journey">Encerrada na triagem. Consulte a observação da equipe nos detalhes.</p><p v-else class="closed-journey">Ainda não há uma situação registrada. Acompanhe as próximas atualizações.</p>`,
  };
  const ReportLine = {
    props: ["report", "layout"],
    emits: ["open"],
    components: {
      AppIcon,
      Journey,
    },
    setup(props) {
      return {
        status: computed(() => D.status(props.report)),
        type: computed(() => D.types[props.report.tipo] || "Ocorrência"),
        date: D.date,
        place: D.place,
      };
    },
    template: `<article class="citizen-report-line" :class="'is-'+report.status"><button type="button" class="report-open" @click="$emit('open',report)" :aria-label="'Abrir '+type+' em '+(report.endereco?.municipio||'local informado')"><div class="report-topline"><time>{{ date(report.criadaEm) }}</time><span>{{ report.protocolo }}</span><span v-if="report.audio" class="audio-indicator"><app-icon name="audio"/>Relato por voz</span></div><div class="report-headline"><h2>{{ type }}<span>{{ report.endereco?.municipio || 'Local informado' }}</span></h2><span class="report-status-text"><i aria-hidden="true"></i>{{ status.label }}</span><app-icon name="arrow"/></div><p class="report-excerpt">{{ report.descricao || (report.audio?'Seu áudio está disponível nos detalhes desta ocorrência.':'Sem observações adicionais.') }}</p><div class="report-location"><app-icon name="pin"/><span>{{ place(report) || 'Localização por coordenadas' }}</span></div><journey :report="report"/></button></article>`,
  };
  const app = createApp({
    components: {
      AppIcon,
      ReportLine,
      Journey,
    },
    setup() {
      const usuario = ref(D.session()),
        denuncias = ref(D.load(usuario.value)),
        busca = ref(""),
        type = ref(""),
        ordenacao = ref("recent"),
        layout = ref("list"),
        selecionado = ref(null),
        janela = ref(null),
        mediaHost = ref(null),
        notice = ref("");
      let saved = "all";
      try {
        saved = localStorage.getItem("minhas_filtro") || "all";
      } catch {}
      const filtrar = ref(
        saved === "concluida"
          ? "encerradas"
          : ["all", "pendente", "analise", "em_andamento", "encerradas"].includes(saved)
            ? saved
            : "all",
      );
      const tabs = computed(() => [
        {
          id: "all",
          label: "Todas",
          count: denuncias.value.length,
        },
        {
          id: "pendente",
          label: "Aguardando",
          count: denuncias.value.filter((r) => r.status === "pendente").length,
        },
        {
          id: "analise",
          label: "Em análise",
          count: denuncias.value.filter((r) => r.status === "analise").length,
        },
        {
          id: "em_andamento",
          label: "Em atendimento",
          count: denuncias.value.filter((r) => r.status === "em_andamento").length,
        },
        {
          id: "encerradas",
          label: "Encerradas",
          count: denuncias.value.filter(D.isClosed).length,
        },
      ]);
      const filtered = computed(() =>
        D.select(denuncias.value, {
          query: busca.value,
          status: filtrar.value,
          type: type.value,
          sort: ordenacao.value,
        }),
      );
      const resumo = computed(() => ({
        active: denuncias.value.filter((r) => !D.isClosed(r)).length,
        closed: denuncias.value.filter(D.isClosed).length,
        audio: denuncias.value.filter((r) => r.audio).length,
      }));
      const latest = computed(
        () => [...denuncias.value].sort((a, b) => D.lastUpdate(b) - D.lastUpdate(a))[0] || null,
      );
      const history = computed(() =>
        selecionado.value
          ? [
              ...(Array.isArray(selecionado.value.historico) && selecionado.value.historico.length
                ? selecionado.value.historico
                : [
                    {
                      status: "pendente",
                      data: selecionado.value.criadaEm,
                      nota: "Recebimento registrado na criação do relato. Não há outras atualizações no histórico.",
                    },
                  ]),
            ].sort((a, b) => (Number(a.data) || 0) - (Number(b.data) || 0))
          : [],
      );
      const firstName = computed(() => usuario.value?.nome?.split(" ")[0] || "");
      const detailStatus = computed(() => (selecionado.value ? D.status(selecionado.value) : null));
      const severity = (r) =>
        ({
          pequeno: "Pequena",
          medio: "Média",
          grande: "Grande",
          "muito-grande": "Muito grande",
        })[r.gravidade] || "Não informada";
      watch(filtrar, (valor) => {
        try {
          localStorage.setItem("minhas_filtro", valor);
        } catch {}
      });
      function reload() {
        const atual = D.session();
        if (!atual || atual.id !== usuario.value?.id || atual.email !== usuario.value?.email) {
          denuncias.value = [];
          closeDetails();
          location.replace("entrar.html");
          return;
        }
        denuncias.value = D.load(atual);
        if (selecionado.value) {
          const recente = denuncias.value.find((r) => r.protocolo === selecionado.value.protocolo);
          if (!recente) closeDetails();
          else selecionado.value = recente;
        }
        notice.value =
          "Atualizado " +
          new Date().toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          });
      }
      async function openDetails(denuncia) {
        selecionado.value = denuncia;
        await nextTick();
        if (!janela.value.open) janela.value.showModal();
        if (mediaHost.value) await window.FFAudio?.mount(mediaHost.value, denuncia);
      }
      function closeDetails() {
        if (mediaHost.value) window.FFAudio?.stopPlayback(mediaHost.value);
        if (janela.value?.open) janela.value.close();
        selecionado.value = null;
      }
      function linked() {
        filtrar.value = "all";
        busca.value = "";
        type.value = "";
        reload();
        notice.value = "Denúncia vinculada. Você já pode acompanhar o atendimento.";
      }
      function armazenamento(evento) {
        if (["reports", "user", "users", null].includes(evento.key)) reload();
      }
      function clearFilters() {
        filtrar.value = "all";
        busca.value = "";
        type.value = "";
        ordenacao.value = "recent";
      }
      onMounted(() => {
        loadMessage?.remove();
        if (!usuario.value) {
          location.replace("entrar.html");
          return;
        }
        window.addEventListener("aq-report-linked", linked);
        window.addEventListener("storage", armazenamento);
      });
      onBeforeUnmount(() => {
        window.removeEventListener("aq-report-linked", linked);
        window.removeEventListener("storage", armazenamento);
        closeDetails();
      });
      return {
        user: usuario,
        reports: denuncias,
        query: busca,
        type,
        sort: ordenacao,
        layout,
        filter: filtrar,
        tabs,
        filtered,
        summary: resumo,
        latest,
        firstName,
        selected: selecionado,
        dialog: janela,
        mediaHost,
        history,
        detailStatus,
        severity,
        notice,
        date: D.date,
        lastUpdate: D.lastUpdate,
        status: D.status,
        place: D.place,
        mapLink: D.mapLink,
        openDetails,
        closeDetails,
        reload,
        clearFilters,
      };
    },
  });
  app.config.errorHandler = () => {
    let box = document.getElementById("citizenRuntimeError");
    if (!box) {
      box = document.createElement("p");
      box.id = "citizenRuntimeError";
      box.className = "citizen-notice";
      box.setAttribute("role", "alert");
      raiz.before(box);
    }
    box.textContent =
      "Não foi possível atualizar o painel. Recarregue a página para tentar novamente.";
  };
  app.mount(raiz);
})();
