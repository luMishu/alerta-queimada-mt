(() => {
  "use strict";

  const $ = (id) => document.getElementById(id),
    DRAFT = "rascunho",
    TTL = 30 * 60 * 1000;
  let blob = null,
    duracaoLocal = 0,
    gravador,
    fluxoAudio,
    temporizador,
    started = 0,
    ativoLocal = false,
    opening = false,
    versao = 0,
    previewURL = null,
    tipoSessaoAnterior,
    travaTela = null,
    paradaEsperada = false,
    motivoInterrupcao = null;
  const formatos = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a" };
  function tipoAudio(tipo) {
    const mime = tipo.split(";")[0].trim().toLowerCase();
    if (["video/mp4", "audio/x-m4a", "audio/m4a"].includes(mime)) return "audio/mp4";
    if (mime === "video/webm") return "audio/webm";
    return mime;
  }
  function db() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(
          Error("O navegador não permite guardar áudio. Use o Live Server ou envie por texto."),
        );
        return;
      }
      const requisicao = indexedDB.open("alerta-queimada-audio", 1);
      requisicao.onupgradeneeded = () => requisicao.result.createObjectStore("audios");
      requisicao.onsuccess = () => resolve(requisicao.result);
      requisicao.onerror = () =>
        reject(Error("Não foi possível acessar o armazenamento de áudio."));
    });
  }
  async function armazenamento(method, chave, valor) {
    const connection = await db();
    return new Promise((resolve, reject) => {
      const transaction = connection.transaction(
        "audios",
        method === "get" ? "readonly" : "readwrite",
      );
      const requisicao =
        method === "put"
          ? transaction.objectStore("audios").put(valor, chave)
          : transaction.objectStore("audios")[method](chave);
      let resultado;
      requisicao.onsuccess = () => (resultado = requisicao.result);
      transaction.oncomplete = () => {
        connection.close();
        resolve(resultado);
      };
      transaction.onerror = () => {
        connection.close();
        reject(
          Error("Não foi possível guardar o áudio. A gravação continua disponível para baixar."),
        );
      };
    });
  }
  function situacao(texto, aviso = false) {
    const el = $("audioStatus");
    if (!el) return;
    if (el.textContent !== texto) el.textContent = texto;
    el.classList.toggle("aviso", aviso);
  }
  const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  /* No celular a tela apaga sozinha (no iPhone, 30 s sem toque) e o navegador deixa de
     captar o microfone. Durante a gravação pedimos para manter a tela ligada. */
  async function manterTelaLigada() {
    try {
      if (!navigator.wakeLock?.request || document.visibilityState !== "visible") return;
      const trava = await navigator.wakeLock.request("screen");
      if (!ativoLocal) { trava.release?.().catch?.(() => {}); return; }
      travaTela = trava;
      travaTela.addEventListener?.("release", () => { if (travaTela === trava) travaTela = null; });
    } catch {}
  }
  function liberarTela() {
    const trava = travaTela;
    travaTela = null;
    try { trava?.release?.()?.catch?.(() => {}); } catch {}
  }
  /* Microfone desligado (ligação, outro aplicativo, tela bloqueada) ou página escondida:
     para a gravação e guarda o que já foi gravado, avisando que ela foi interrompida. */
  function interromper(tentativa, motivo) {
    if (tentativa !== versao || !ativoLocal) return;
    motivoInterrupcao = motivoInterrupcao || motivo;
    try { if (gravador?.state === "recording") gravador.stop(); } catch {}
  }
  const MOTIVOS = {
    microfone: "o microfone foi desligado (por exemplo, por uma ligação ou outro aplicativo)",
    tela: "a tela foi bloqueada ou você saiu da página",
    erro: "o navegador parou a gravação",
  };
  function prepararSessaoDeAudio() {
    const sessao = navigator.audioSession;
    if (!sessao) return;
    try {
      const anterior = sessao.type;
      sessao.type = "play-and-record";
      tipoSessaoAnterior = anterior;
    } catch {}
  }
  function release() {
    clearInterval(temporizador);
    liberarTela();
    fluxoAudio?.getTracks().forEach((track) => track.stop());
    fluxoAudio = null;
    if (tipoSessaoAnterior !== undefined) {
      try { navigator.audioSession.type = tipoSessaoAnterior; } catch {}
      tipoSessaoAnterior = undefined;
    }
  }
  function renderizar() {
    if (!$("audioRecord")) return;
    $("audioRecord").textContent = ativoLocal
      ? "Parar gravação"
      : blob
        ? "Gravar novamente"
        : "Gravar relato";
    $("audioRecord").setAttribute("aria-pressed", String(ativoLocal));
    $("audioRecord").disabled = opening;
    $("audioCard").classList.toggle("recording", ativoLocal);
    $("audioPlayer").hidden = !blob;
    $("audioDelete").hidden = !blob;
    $("audioDownload").hidden = !blob;
    if (blob) $("description").closest(".field").classList.remove("error");
    $("descriptionHint").textContent = blob
      ? "Áudio pronto. Para enviar por escrito, exclua a gravação."
      : "Escreva o relato ou grave um áudio. Uma das duas opções é suficiente.";
    if (blob) {
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = URL.createObjectURL(blob);
      $("audioPlayer").src = previewURL;
      $("audioDownload").href = previewURL;
      $("audioDownload").download =
        "relato." + formatos[tipoAudio(blob.type)];
    } else {
      $("audioPlayer").pause();
      $("audioPlayer").removeAttribute("src");
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = null;
    }
  }
  function limpar() {
    if ($("audioTime")) $("audioTime").textContent = "00:00";
    versao++;
    paradaEsperada = true;
    if (gravador?.state === "recording") gravador.stop();
    release();
    blob = null;
    duracaoLocal = 0;
    ativoLocal = false;
    opening = false;
    renderizar();
    situacao("Até 2 minutos. Você pode ouvir e refazer antes de enviar.");
  }
  let savedAt = 0, draftFiles = [];
  const api = (window.FFAudio = {
    ready: Promise.resolve(),
    has: () => !!blob,
    isRecording: () => ativoLocal || opening,
    clear: limpar,
    file: () => blob && new File([blob], "relato." + formatos[tipoAudio(blob.type)], {
      type: tipoAudio(blob.type), lastModified: savedAt,
    }),
    draftFiles: () => draftFiles,
    async saveDraft(files) {
      await api.ready;
      if (blob || files.length)
        await armazenamento("put", DRAFT, {
          blob,
          files,
          duration: duracaoLocal,
          savedAt: Date.now(),
        });
      else if (window.indexedDB) await armazenamento("delete", DRAFT).catch(() => {});
    },
    async deleteDraft() {
      if (window.indexedDB) await armazenamento("delete", DRAFT).catch(() => {});
    },
  });
  if ($("audioRecord")) {
    $("audioPlayer").addEventListener("error", () => {
      if (blob) situacao("O navegador não conseguiu reproduzir a gravação. Tente gravar novamente ou escreva o relato.");
    });
    let shouldRestore = false;
    try {
      shouldRestore = !!sessionStorage.getItem("denuncia_draft");
    } catch {}
    api.ready = (async () => {
      if (!shouldRestore) return;
      try {
        const dados = await armazenamento("get", DRAFT);
        if (dados && Date.now() - dados.savedAt < TTL) {
          draftFiles = dados.files || [];
          if (!dados.blob) return;
          blob = dados.blob;
          savedAt = dados.savedAt;
          duracaoLocal = dados.duration;
          renderizar();
          situacao("Gravação do rascunho recuperada. Você não precisa gravar novamente.");
        }
      } catch (erro) {
        situacao(erro.message);
      }
    })();
    $("audioRecord").addEventListener("click", async () => {
      if (ativoLocal) {
        paradaEsperada = true;
        gravador.stop();
        return;
      }
      if (opening) return;
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        situacao(
          "Gravação indisponível neste navegador. Abra por HTTPS ou localhost em um navegador atualizado e permita o microfone, ou escreva o relato.",
        );
        return;
      }
      if (blob && !confirm("Substituir a gravação atual por uma nova?")) return;
      limpar();
      const tentativa = ++versao;
      opening = true;
      renderizar();
      situacao("Aguardando permissão do microfone…");
      try {
        prepararSessaoDeAudio();
        const acquired = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        if (tentativa !== versao) {
          acquired.getTracks().forEach((track) => track.stop());
          return;
        }
        fluxoAudio = acquired;
        for (const faixa of acquired.getTracks()) {
          faixa.addEventListener?.("ended", () => interromper(tentativa, "microfone"));
          faixa.addEventListener?.("mute", () => interromper(tentativa, "microfone"));
        }
        const formatosAceitos = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
        if (navigator.vendor?.startsWith("Apple")) formatosAceitos.unshift("audio/mp4");
        else formatosAceitos.push("audio/mp4");
        let tipoSolicitado;
        let erroAoIniciar;
        for (const tipo of [...formatosAceitos, null]) {
          if (tipo && MediaRecorder.isTypeSupported && !MediaRecorder.isTypeSupported(tipo)) continue;
          try {
            gravador = tipo ? new MediaRecorder(fluxoAudio, { mimeType: tipo }) : new MediaRecorder(fluxoAudio);
            gravador.start();
            tipoSolicitado = tipo;
            erroAoIniciar = null;
            break;
          } catch (erro) {
            erroAoIniciar = erro;
          }
        }
        if (erroAoIniciar) throw erroAoIniciar;
        const partes = [];
        gravador.ondataavailable = (evento) => {
          if (tentativa === versao && evento.data.size) partes.push(evento.data);
        };
        gravador.onstop = () => {
          if (tentativa !== versao) return;
          release();
          ativoLocal = false;
          opening = false;
          const formato = [partes[0]?.type, gravador.mimeType, tipoSolicitado]
            .filter(Boolean).map(tipoAudio).find((mime) => formatos[mime]);
          if (!formato) {
            limpar();
            situacao("O navegador gravou em um formato incompatível. Escreva o relato ou use outro navegador.");
            return;
          }
          const audio = new Blob(partes, { type: formato });
          duracaoLocal = Math.min(120, (Date.now() - started) / 1000);
          if (!audio.size || audio.size > 10 * 1024 * 1024) {
            limpar();
            situacao(
              "Não foi possível aproveitar a gravação. Grave novamente, com até 2 minutos ou 10 MB.",
            );
            return;
          }
          blob = audio;
          savedAt = Date.now();
          renderizar();
          // Parada que a pessoa não pediu (nem o limite de 2 min): a gravação foi interrompida.
          if (!paradaEsperada) {
            situacao(
              `Gravação interrompida aos ${relogio(duracaoLocal)}: ${MOTIVOS[motivoInterrupcao] || MOTIVOS.microfone}. ` +
                "O que foi gravado até ali foi guardado. Ouça antes de enviar ou grave novamente.",
              true,
            );
            return;
          }
          situacao(
            "Gravação pronta. Ouça para conferir. A descrição escrita não é mais obrigatória.",
          );
        };
        gravador.onerror = () => {
          if (tentativa !== versao) return;
          // Tenta guardar o que já foi gravado; o navegador costuma encerrar com "stop".
          motivoInterrupcao = motivoInterrupcao || "erro";
          try { if (gravador.state !== "inactive") gravador.stop(); } catch {}
          setTimeout(() => {
            if (tentativa !== versao || !ativoLocal) return;
            limpar();
            situacao("Não foi possível concluir a gravação. Tente novamente ou use texto.", true);
          }, 1500);
        };
        started = Date.now();
        opening = false;
        ativoLocal = true;
        paradaEsperada = false;
        motivoInterrupcao = null;
        renderizar();
        void manterTelaLigada();
        temporizador = setInterval(() => {
          const seconds = Math.floor((Date.now() - started) / 1000);
          $("audioTime").textContent =
            `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
          situacao("Gravando. Fale o que está acontecendo e onde fica o local.");
          if (seconds >= 120 && gravador.state === "recording") {
            paradaEsperada = true;
            gravador.stop();
          }
        }, 250);
      } catch (erro) {
        if (tentativa !== versao) return;
        limpar();
        situacao(
          erro.name === "NotAllowedError"
            ? "Microfone não permitido. Você pode liberar a permissão ou escrever o relato."
            : erro.name === "NotSupportedError"
              ? "Este navegador não conseguiu iniciar a gravação. Abra o site diretamente no Safari ou Chrome, ou escreva o relato."
              : "Não foi possível acessar o microfone. Tente novamente ou escreva o relato.",
        );
      }
    });
    $("audioDelete").addEventListener("click", limpar);
    // Ao bloquear a tela ou trocar de aplicativo, o celular corta o microfone da página.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") interromper(versao, "tela");
    });
    renderizar();
  }
  window.addEventListener("pagehide", () => {
    versao++;
    release();
    if (previewURL) URL.revokeObjectURL(previewURL);
  });
})();
