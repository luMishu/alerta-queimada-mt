/* ==========================================================
   theme.js — Alerta Queimada MT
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

  function setIcon(btn, name) {
    if (!btn) return;
    const old = btn.querySelector("i, svg");
    if (old) old.remove();
    const icon = document.createElement("i");
    icon.setAttribute("data-lucide", name);
    btn.appendChild(icon);
    if (window.lucide && typeof lucide.createIcons === "function") lucide.createIcons();
  }

  function applyTheme(theme, animate) {
    const btn = document.getElementById("themeToggle");
    const icon = theme === "dark" ? "sun" : "moon";

    if (btn && animate) {
      btn.classList.add("rippling", "switching");
      setTimeout(function () {
        setIcon(btn, icon);
        requestAnimationFrame(function () { btn.classList.remove("switching"); });
      }, 250);
      setTimeout(function () { btn.classList.remove("rippling"); }, 650);
    } else {
      setIcon(btn, icon);
    }

    htmlEl.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
    document.dispatchEvent(new CustomEvent("aq:theme", { detail: { theme: theme } }));
  }

  function init() {
    const btn = document.getElementById("themeToggle");
    if (!btn) return;
    setIcon(btn, currentTheme() === "dark" ? "sun" : "moon");
    btn.addEventListener("click", function () {
      applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
    });
  }

  /* Outra aba trocou o tema? Reflete aqui também. */
  window.addEventListener("storage", function (e) {
    if (e.key !== "theme" || !e.newValue) return;
    htmlEl.setAttribute("data-theme", e.newValue);
    setIcon(document.getElementById("themeToggle"), e.newValue === "dark" ? "sun" : "moon");
  });

  window.AQTheme = { apply: applyTheme, current: currentTheme };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
