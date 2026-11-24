/* Recuperação local explícita. Em produção, a prova e a autorização são do servidor. */
(() => {
  "use strict";

  const KEY = "aq_vinculos_pendentes",
    TTL = 24 * 60 * 60 * 1000;
  const ler = (store, chave, fallback) => {
    try {
      return JSON.parse(store.getItem(chave) || "null") ?? fallback;
    } catch {
      return fallback;
    }
  };
  const denuncias = () => {
    const lista = ler(localStorage, "reports", []);
    return Array.isArray(lista) ? lista : [];
  };
  const comprovantes = () => {
    const lista = ler(sessionStorage, KEY, []);
    return Array.isArray(lista)
      ? lista.filter(
          (t) =>
            t &&
            typeof t.protocolo === "string" &&
            /^[a-f0-9]{64}$/.test(t.token) &&
            Number.isFinite(t.expiraEm) &&
            t.expiraEm > Date.now(),
        )
      : [];
  };
  const digest = async (comprovante) =>
    Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(comprovante))),
    )
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  function perfilAtual() {
    if (localStorage.getItem("admin") || localStorage.getItem("operador")) return null;
    const atual = ler(localStorage, "user", null);
    if (!atual || atual.perfil !== "cidadao" || atual.ativo === false || !atual.id || !atual.email)
      return null;
    const usuarios = ler(localStorage, "users", []);
    const recente = Array.isArray(usuarios)
      ? usuarios.find((u) => u.id === atual.id && u.email === atual.email)
      : null;
    return recente && recente.ativo !== false && (!recente.perfil || recente.perfil === "cidadao")
      ? atual
      : null;
  }
  async function pendente() {
    if (!crypto.subtle) return [];
    const all = denuncias(),
      valido = [];
    for (const comprovanteAtual of comprovantes()) {
      const registro = all.find((r) => r.protocolo === comprovanteAtual.protocolo);
      if (
        registro?.anonima !== true ||
        registro.userEmail ||
        registro.usuarioId ||
        !registro.recuperacaoLocal ||
        registro.recuperacaoLocal.expiraEm <= Date.now()
      )
        continue;
      if ((await digest(comprovanteAtual.token)) === registro.recuperacaoLocal.hash)
        valido.push({
          ticket: comprovanteAtual,
          record: registro,
        });
    }
    return valido;
  }
  const api = (window.AQVinculo = {
    async prepare(registro) {
      if (!registro.anonima) return false;
      if (!crypto.subtle || !crypto.getRandomValues) return false;
      const comprovante = Array.from(crypto.getRandomValues(new Uint8Array(32)))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const expiraEm = Date.now() + TTL;
      // A chave nunca é colocada no endereço nem no registro público.
      const proof = {
        hash: await digest(comprovante),
        expiraEm,
      };
      try {
        sessionStorage.setItem(
          KEY,
          JSON.stringify(
            [
              ...comprovantes(),
              {
                protocolo: registro.protocolo,
                token: comprovante,
                expiraEm,
              },
            ].slice(-5),
          ),
        );
      } catch {
        return false;
      }
      registro.recuperacaoLocal = proof;
      return true;
    },
    pending: pendente,
    async link(protocol) {
      const usuario = perfilAtual();
      if (!usuario) throw Error("Entre com uma conta de cidadão ativa para vincular.");
      const itemAtual = (await pendente()).find((p) => p.record.protocolo === protocol);
      if (!itemAtual) throw Error("O comprovante desta denúncia expirou ou não está nesta aba.");
      const recente = perfilAtual();
      if (!recente || recente.id !== usuario.id || recente.email !== usuario.email)
        throw Error("Sua conta mudou. Entre novamente antes de vincular.");
      const all = denuncias(),
        registro = all.find((r) => r.protocolo === protocol);
      if (
        !registro ||
        !registro.anonima ||
        registro.userEmail ||
        registro.recuperacaoLocal?.hash !== itemAtual.record.recuperacaoLocal.hash ||
        registro.recuperacaoLocal.expiraEm <= Date.now()
      )
        throw Error("Essa denúncia não está mais disponível para vinculação.");
      registro.anonima = false;
      registro.userEmail = usuario.email;
      registro.usuarioId = usuario.id;
      registro.vinculadaEm = Date.now();
      delete registro.recuperacaoLocal;
      registro.historico = [
        ...(registro.historico || []),
        {
          status: registro.status,
          data: Date.now(),
          nota: "Acompanhamento vinculado à conta por confirmação do cidadão.",
        },
      ];
      localStorage.setItem("reports", JSON.stringify(all));
      try {
        sessionStorage.setItem(
          KEY,
          JSON.stringify(comprovantes().filter((t) => t.protocolo !== protocol)),
        );
      } catch {}
      window.AQ?.log?.(usuario.email, "Vinculou denúncia à conta", protocol);
      window.dispatchEvent(
        new CustomEvent("aq-report-linked", {
          detail: {
            protocolo: protocol,
          },
        }),
      );
      return registro;
    },
    async decline(protocol) {
      if (!(await pendente()).some((itemAtual) => itemAtual.record.protocolo === protocol))
        throw Error("Comprovante de recuperação indisponível.");
      const all = denuncias(),
        registro = all.find((r) => r.protocolo === protocol);
      if (registro?.anonima) delete registro.recuperacaoLocal;
      localStorage.setItem("reports", JSON.stringify(all));
      sessionStorage.setItem(
        KEY,
        JSON.stringify(comprovantes().filter((t) => t.protocolo !== protocol)),
      );
    },
  });
  async function init() {
    const page = location.pathname.split("/").pop();
    const itens = await pendente();
    if (!itens.length) {
      if (
        page === "acompanhar.html" &&
        document.getElementById("trackingTitle")?.textContent === "Denúncia recebida"
      )
        document.getElementById("trackingText").textContent =
          "A denúncia foi registrada anonimamente. Não há comprovante de vinculação válido nesta aba. Envios anteriores a esta versão não são associados automaticamente à conta. Para acompanhar novos envios, entre antes de enviar ou use o comprovante oferecido na mesma aba.";
      return;
    }
    if (page === "entrar.html") {
      const note = document.createElement("div");
      note.className = "link-recovery-note";
      note.setAttribute("role", "status");
      note.textContent =
        "Há uma denúncia recém-enviada nesta aba. Depois de entrar ou criar sua conta, você poderá confirmar a vinculação para acompanhar.";
      document.getElementById("loginForm")?.before(note);
      if (new URLSearchParams(location.search).get("tab") === "signup")
        document.querySelector('[data-tab="signup"]')?.click();
    }
    if (page === "acompanhar.html") {
      const titulo = document.getElementById("trackingTitle"),
        texto = document.getElementById("trackingText");
      if (titulo) titulo.textContent = "Denúncia recebida";
      if (texto)
        texto.textContent =
          "Se quiser acompanhar esta denúncia, entre ou crie sua conta nesta mesma aba e confirme a vinculação. Ela deixa de ser anônima para o sistema após sua confirmação. O comprovante fica disponível por 24 horas.";
      const login = document.querySelector('.tracking-message a[href="entrar.html"]');
      if (login) {
        login.href = "entrar.html?redirect=vincular";
        login.textContent = perfilAtual()
          ? "Vincular à minha conta"
          : "Entrar e acompanhar esta denúncia";
        if (perfilAtual()) login.href = "minhas-denuncias.html";
      }
      if (login && !perfilAtual()) {
        const signup = document.createElement("a");
        signup.href = "entrar.html?redirect=vincular&tab=signup";
        signup.className = "btn btn-outline";
        signup.textContent = "Criar conta para acompanhar";
        login.after(signup);
      }
    }
    if (page !== "minhas-denuncias.html" || !perfilAtual()) return;
    let indice = 0,
      expectedAccount = null;
    const janela = document.createElement("dialog");
    janela.className = "link-recovery-dialog";
    janela.setAttribute("aria-labelledby", "linkRecoveryTitle");
    janela.innerHTML =
      '<div class="link-recovery-content"><span class="link-recovery-kicker">ACOMPANHAMENTO</span><h2 id="linkRecoveryTitle" tabindex="-1">Esta denúncia é sua?</h2><p id="linkRecoveryDetails"></p><p class="link-recovery-privacy">Ao confirmar, a denúncia ficará associada à sua conta e deixará de ser anônima para o sistema. Ela aparecerá em Minhas denúncias, com o relato e o andamento.</p><p class="link-recovery-help">“Manter anônima” encerra esta oferta. “Decidir depois” mantém a opção no prazo disponível.</p><p id="linkRecoveryError" role="alert"></p><div class="link-recovery-actions"><button type="button" id="linkRecoveryConfirm" class="btn btn-primary">Vincular à minha conta</button><button type="button" id="linkRecoveryDecline" class="btn btn-outline">Manter anônima</button><button type="button" id="linkRecoveryLater" class="btn btn-ghost">Decidir depois</button></div></div>';
    document.body.append(janela);
    function mostrar() {
      const account = perfilAtual();
      expectedAccount = account
        ? {
            id: account.id,
            email: account.email,
          }
        : null;
      const itemAtual = itens[indice];
      if (!itemAtual) {
        janela.close();
        janela.remove();
        return;
      }
      const location = itemAtual.record.endereco?.municipio || "local informado";
      janela.querySelector("#linkRecoveryDetails").textContent =
        `Relato enviado em ${new Date(itemAtual.record.criadaEm).toLocaleString("pt-BR")} · ${location}. Vincular à conta ${perfilAtual()?.email || ""}?`;
      janela.querySelector("#linkRecoveryError").textContent = "";
      if (!janela.open) {
        janela.showModal();
        janela.querySelector("#linkRecoveryTitle").focus();
      }
    }
    let busy = false;
    async function decide(ligacao) {
      if (busy) return;
      busy = true;
      const buttons = [...janela.querySelectorAll("button")];
      buttons.forEach((b) => (b.disabled = true));
      try {
        if (ligacao) {
          const account = perfilAtual();
          if (
            !expectedAccount ||
            !account ||
            account.id !== expectedAccount.id ||
            account.email !== expectedAccount.email
          )
            throw Error("A conta mudou. Reabra esta página e confira a conta antes de confirmar.");
          await api.link(itens[indice].record.protocolo);
        } else await api.decline(itens[indice].record.protocolo);
        indice++;
        mostrar();
      } catch (e) {
        janela.querySelector("#linkRecoveryError").textContent = e.message;
      } finally {
        busy = false;
        buttons.forEach((b) => (b.disabled = false));
      }
    }
    janela.querySelector("#linkRecoveryConfirm").onclick = () => decide(true);
    janela.querySelector("#linkRecoveryDecline").onclick = () => decide(false);
    janela.querySelector("#linkRecoveryLater").onclick = () => janela.close();
    mostrar();
  }
  const inicio = () => init().catch(() => {});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", inicio);
  else inicio();
})();
