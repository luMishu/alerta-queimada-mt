/* Relato por áudio do protótipo: mídia no IndexedDB, referência na denúncia. */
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
    previewURL = null;
  const playbackURLs = new Map();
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
  function situacao(texto) {
    const el = $("audioStatus");
    if (el && el.textContent !== texto) el.textContent = texto;
  }
  function release() {
    clearInterval(temporizador);
    fluxoAudio?.getTracks().forEach((track) => track.stop());
    fluxoAudio = null;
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
    $("description").required = !blob;
    $("descriptionHint").textContent = blob
      ? "Áudio pronto: você não precisa escrever. O texto abaixo é apenas um complemento."
      : "Escreva o relato ou grave um áudio. Uma das duas opções é suficiente.";
    if (blob) {
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = URL.createObjectURL(blob);
      $("audioPlayer").src = previewURL;
      $("audioDownload").href = previewURL;
      $("audioDownload").download =
        "relato." +
        (blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm");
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
    if (gravador?.state === "recording") gravador.stop();
    release();
    blob = null;
    duracaoLocal = 0;
    ativoLocal = false;
    opening = false;
    renderizar();
    situacao("Até 2 minutos. Você pode ouvir e refazer antes de enviar.");
  }
  const api = (window.FFAudio = {
    ready: Promise.resolve(),
    has: () => !!blob,
    isRecording: () => ativoLocal || opening,
    clear: limpar,
    async save(protocol) {
      if (!blob) return null;
      const meta = {
        id: protocol,
        duracao: duracaoLocal,
        tipo: blob.type,
      };
      await armazenamento("put", protocol, {
        ...meta,
        blob,
      });
      return meta;
    },
    async saveDraft() {
      await api.ready;
      if (blob)
        await armazenamento("put", DRAFT, {
          blob,
          duration: duracaoLocal,
          savedAt: Date.now(),
        });
      else if (window.indexedDB) await armazenamento("delete", DRAFT).catch(() => {});
    },
    async deleteDraft() {
      if (window.indexedDB) await armazenamento("delete", DRAFT).catch(() => {});
    },
    async remove(protocol) {
      if (window.indexedDB) await armazenamento("delete", protocol);
    },
    async mount(recipiente, denuncia) {
      if (!denuncia.audio) return;
      const box = document.createElement("section");
      box.className = "saved-audio";
      const titulo = document.createElement("h4");
      titulo.textContent = "Relato por voz";
      const player = document.createElement("audio");
      player.controls = true;
      player.preload = "metadata";
      player.setAttribute("aria-label", "Ouvir o relato por voz desta ocorrência");
      const info = document.createElement("p");
      info.setAttribute("role", "status");
      info.textContent = "Carregando gravação…";
      box.append(titulo, player, info);
      recipiente.append(box);
      try {
        let sessao = null;
        for (const chave of ["user", "operador", "admin"]) {
          try {
            sessao = JSON.parse(localStorage.getItem(chave) || "null");
          } catch {}
          if (sessao) break;
        }
        if (
          !sessao ||
          sessao.ativo === false ||
          (!["admin", "bombeiro"].includes(sessao.perfil) &&
            (!denuncia.userEmail ||
              (sessao.email !== denuncia.userEmail && sessao.id !== denuncia.usuarioId)))
        )
          throw Error("Entre com uma conta autorizada para ouvir este relato.");
        const dados = await armazenamento("get", denuncia.audio.id);
        if (!dados?.blob)
          throw Error(
            "A gravação não está neste navegador. Ela pode ter sido removida dos dados locais.",
          );
        if (!box.isConnected) return;
        const old = playbackURLs.get(recipiente);
        if (old) URL.revokeObjectURL(old);
        const url = URL.createObjectURL(dados.blob);
        playbackURLs.set(recipiente, url);
        player.src = url;
        info.textContent =
          "Áudio salvo neste navegador. Duração: " + Math.max(1, Math.round(dados.duracao)) + " s.";
      } catch (erro) {
        player.remove();
        info.textContent = erro.message;
      }
    },
    stopPlayback(recipiente) {
      recipiente.querySelectorAll("audio").forEach((player) => player.pause());
      const url = playbackURLs.get(recipiente);
      if (url) {
        URL.revokeObjectURL(url);
        playbackURLs.delete(recipiente);
      }
    },
  });
  if ($("audioRecord")) {
    let shouldRestore = false;
    try {
      shouldRestore = !!sessionStorage.getItem("denuncia_draft");
    } catch {}
    api.ready = (async () => {
      if (!shouldRestore) return;
      try {
        const dados = await armazenamento("get", DRAFT);
        if (dados?.blob && Date.now() - dados.savedAt < TTL) {
          blob = dados.blob;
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
        const acquired = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        if (tentativa !== versao) {
          acquired.getTracks().forEach((track) => track.stop());
          return;
        }
        fluxoAudio = acquired;
        const type = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/mp4",
          "audio/ogg;codecs=opus",
        ].find((t) => MediaRecorder.isTypeSupported(t));
        gravador = type
          ? new MediaRecorder(fluxoAudio, {
              mimeType: type,
            })
          : new MediaRecorder(fluxoAudio);
        const partes = [];
        gravador.ondataavailable = (evento) => {
          if (tentativa === versao && evento.data.size) partes.push(evento.data);
        };
        gravador.onstop = () => {
          if (tentativa !== versao) return;
          release();
          ativoLocal = false;
          opening = false;
          const audio = new Blob(partes, {
            type: gravador.mimeType || "audio/webm",
          });
          duracaoLocal = Math.min(120, (Date.now() - started) / 1000);
          if (!audio.size || audio.size > 10 * 1024 * 1024) {
            limpar();
            situacao(
              "Não foi possível aproveitar a gravação. Grave novamente, com até 2 minutos ou 10 MB.",
            );
            return;
          }
          blob = audio;
          renderizar();
          situacao(
            "Gravação pronta. Ouça para conferir. A descrição escrita não é mais obrigatória.",
          );
        };
        gravador.onerror = () => {
          if (tentativa !== versao) return;
          limpar();
          situacao("Não foi possível concluir a gravação. Tente novamente ou use texto.");
        };
        gravador.start(1000);
        started = Date.now();
        opening = false;
        ativoLocal = true;
        renderizar();
        temporizador = setInterval(() => {
          const seconds = Math.floor((Date.now() - started) / 1000);
          $("audioTime").textContent =
            `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
          situacao("Gravando. Fale o que está acontecendo e onde fica o local.");
          if (seconds >= 120 && gravador.state === "recording") gravador.stop();
        }, 250);
      } catch (erro) {
        if (tentativa !== versao) return;
        limpar();
        situacao(
          erro.name === "NotAllowedError"
            ? "Microfone não permitido. Você pode liberar a permissão ou escrever o relato."
            : "Não foi possível acessar o microfone. Tente novamente ou escreva o relato.",
        );
      }
    });
    $("audioDelete").addEventListener("click", limpar);
    renderizar();
  }
  window.addEventListener("pagehide", () => {
    versao++;
    release();
    if (previewURL) URL.revokeObjectURL(previewURL);
    playbackURLs.forEach((url) => URL.revokeObjectURL(url));
  });
})();
