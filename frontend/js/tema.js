/* ==========================================================
   js/tema.js — Alerta Queimada MT
   Alternância de tema claro/escuro, compartilhada por todas as
   páginas. O tema inicial é aplicado no <head> (script anti-flash);
   aqui cuidamos apenas do botão #themeToggle, do ícone e da
   persistência em localStorage("theme").
   ========================================================== */
(function () {
  "use strict";

  const htmlEl = document.documentElement;
  function currentTheme() {
    return htmlEl.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }
  function setIcon(btn, nome) {
    if (!btn) return;
    const old = btn.querySelector("i, svg");
    if (old) old.remove();
    const icon = document.createElement("i");
    icon.setAttribute("data-lucide", nome);
    btn.appendChild(icon);
    if (window.lucide && typeof lucide.createIcons === "function") lucide.createIcons();
  }
  function aplicarTema(tema, animate) {
    const btn = document.getElementById("themeToggle");
    const icon = tema === "dark" ? "sun" : "moon";
    if (btn && animate) {
      btn.classList.add("rippling", "switching");
      setTimeout(function () {
        setIcon(btn, icon);
        requestAnimationFrame(function () {
          btn.classList.remove("switching");
        });
      }, 250);
      setTimeout(function () {
        btn.classList.remove("rippling");
      }, 650);
    } else {
      setIcon(btn, icon);
    }
    htmlEl.setAttribute("data-theme", tema);
    localStorage.setItem("theme", tema);
    document.dispatchEvent(
      new CustomEvent("aq:theme", {
        detail: {
          theme: tema,
        },
      }),
    );
  }
  function init() {
    const btn = document.getElementById("themeToggle");
    if (!btn) return;
    setIcon(btn, currentTheme() === "dark" ? "sun" : "moon");
    btn.addEventListener("click", function () {
      aplicarTema(currentTheme() === "dark" ? "light" : "dark", true);
    });
  }

  /* Outra aba trocou o tema? Reflete aqui também. */
  window.addEventListener("storage", function (e) {
    if (e.key !== "theme" || !e.newValue) return;
    htmlEl.setAttribute("data-theme", e.newValue);
    setIcon(document.getElementById("themeToggle"), e.newValue === "dark" ? "sun" : "moon");
  });
  window.AQTheme = {
    apply: aplicarTema,
    current: currentTheme,
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
