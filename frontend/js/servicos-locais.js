/* Adaptador local síncrono. Não faz requisições nem implementa servidor. */
window.AQServices = (() => {
  "use strict";

  const failures = new Map();
  function fail(chave, cause, action) {
    const erro = new Error(
      action === "save"
        ? "Não foi possível salvar neste navegador. Seus dados não foram substituídos. Libere espaço ou confira as permissões de armazenamento."
        : "Não foi possível ler os dados locais. Eles foram preservados. Não limpe o navegador antes de conferir uma cópia dos dados.",
    );
    erro.code = action === "save" ? "LOCAL_WRITE_FAILED" : "LOCAL_READ_FAILED";
    erro.key = chave;
    erro.cause = cause;
    failures.set(chave, erro);
    window.dispatchEvent(
      new CustomEvent("aq:data-error", {
        detail: {
          key: chave,
          message: erro.message,
        },
      }),
    );
    return erro;
  }
  function ler(chave, fallback = null) {
    try {
      const valor = localStorage.getItem(chave);
      return valor === null ? fallback : JSON.parse(valor);
    } catch (e) {
      throw fail(chave, e, "read");
    }
  }
  function gravar(chave, valor) {
    try {
      if (failures.has(chave)) {
        if (["reports", "users", "internal_users", "audit_logs"].includes(chave)) lista(chave);
        else ler(chave);
      }
      localStorage.setItem(chave, JSON.stringify(valor));
      failures.delete(chave);
      return valor;
    } catch (e) {
      if (e.code === "LOCAL_READ_FAILED") throw e;
      throw fail(chave, e, "save");
    }
  }
  function lista(chave) {
    const valor = ler(chave, []);
    if (!Array.isArray(valor)) throw fail(chave, new Error("Formato inválido"), "read");
    return valor;
  }
  function safeList(chave) {
    try {
      return lista(chave);
    } catch {
      return [];
    }
  }
  const denuncias = {
    list: () => lista("reports"),
    save: (itens) => {
      if (!Array.isArray(itens)) throw new TypeError("A lista de denúncias precisa ser um array.");
      return gravar("reports", itens);
    },
    add: (itemAtual) => {
      const itens = lista("reports");
      if (itens.some((r) => r.protocolo === itemAtual.protocolo))
        throw Error("Esta denúncia já foi registrada.");
      itens.push(itemAtual);
      return denuncias.save(itens);
    },
  };
  return {
    mode: "local",
    storage: {
      read: ler,
      write: gravar,
      list: lista,
      safeList,
    },
    reports: denuncias,
    errors: () =>
      [...failures.values()].map((e) => ({
        key: e.key,
        message: e.message,
      })),
    demo: {
      enabled: () => new URLSearchParams(location.search).get("demo") === "1",
    },
  };
})();
