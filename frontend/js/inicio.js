lucide.createIcons();
const htmlEl = document.documentElement;
const toast = document.getElementById("toast");
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");
const panelLink = document.getElementById("panelLink");
const loginBtn = document.getElementById("loginBtn");

/* ====================== SESSÃO DO USUÁRIO ====================== */
/* Quando há sessão, js/menu-conta.js substitui o botão "Entrar" pelo
   avatar + menu do usuário. Aqui não montamos mais nada à mão. */
const currentUser = JSON.parse(localStorage.getItem("user") || "null");

/* Toast */
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

/* Menu mobile */
function closeMenu() {
  mainNav.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
}
menuBtn.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
});
mainNav.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMenu));
window.addEventListener("resize", () => {
  if (window.innerWidth > 800) closeMenu();
});

/* =========================
   CARROSSEL (corrigido)
   ========================= */
const slides = document.querySelectorAll("#slides .slide");
const dotsWrap = document.getElementById("dots");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const carousel = document.getElementById("carousel");
let currentIndex = 0;
let autoplayTimer = null;
const AUTOPLAY_MS = 6000;
let carouselPaused = false;
const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");

/* Cria as bolinhas */
slides.forEach((_, i) => {
  const dot = document.createElement("button");
  dot.className = "dot-indicator" + (i === 0 ? " active" : "");
  dot.setAttribute("aria-label", `Ir para slide ${i + 1}`);
  dot.addEventListener("click", () => {
    goToSlide(i);
    restartAutoplay();
  });
  dotsWrap.appendChild(dot);
});
const dots = dotsWrap.querySelectorAll(".dot-indicator");

/* Troca de slide SEM mexer no timer */
function goToSlide(indice) {
  currentIndex = (indice + slides.length) % slides.length;
  slides.forEach((s, i) => {
    s.classList.toggle("active", i === currentIndex);
    s.setAttribute("aria-hidden", String(i !== currentIndex));
  });
  dots.forEach((d, i) => {
    d.classList.toggle("active", i === currentIndex);
    d.setAttribute("aria-current", String(i === currentIndex));
  });
}
function nextSlide() {
  goToSlide(currentIndex + 1);
}
function prevSlide() {
  goToSlide(currentIndex - 1);
}
nextBtn.addEventListener("click", () => {
  nextSlide();
  restartAutoplay();
});
prevBtn.addEventListener("click", () => {
  prevSlide();
  restartAutoplay();
});

/* Autoplay — sempre garante apenas 1 timer */
function startAutoplay() {
  stopAutoplay();
  if (
    carouselPaused ||
    motionPreference?.matches ||
    document.documentElement.dataset.a11yMotion === "true" ||
    carousel.contains(document.activeElement) ||
    document.hidden
  )
    return;
  autoplayTimer = setInterval(() => {
    goToSlide(currentIndex + 1);
  }, AUTOPLAY_MS);
}
function stopAutoplay() {
  if (autoplayTimer) {
    clearInterval(autoplayTimer);
    autoplayTimer = null;
  }
}
function restartAutoplay() {
  stopAutoplay();
  startAutoplay();
}

/* Pausa explícita, por teclado e conforme preferências de movimento. */
const pauseButton = document.createElement("button");
pauseButton.type = "button";
pauseButton.className = "carousel-pause";
pauseButton.textContent = "Pausar apresentação";
pauseButton.setAttribute("aria-pressed", "false");
carousel.append(pauseButton);
pauseButton.addEventListener("click", () => {
  carouselPaused = !carouselPaused;
  pauseButton.textContent = carouselPaused ? "Retomar apresentação" : "Pausar apresentação";
  pauseButton.setAttribute("aria-pressed", String(carouselPaused));
  restartAutoplay();
});
carousel.setAttribute("role", "region");
carousel.setAttribute("aria-label", "Apresentação sobre prevenção de queimadas");
carousel.addEventListener("focusin", stopAutoplay);
carousel.addEventListener("focusout", () => queueMicrotask(restartAutoplay));
new MutationObserver(restartAutoplay).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-a11y-motion"],
});
motionPreference?.addEventListener?.("change", restartAutoplay);
document.addEventListener("visibilitychange", restartAutoplay);
goToSlide(0);
startAutoplay();

/* Pausa no hover */
carousel.addEventListener("mouseenter", stopAutoplay);
carousel.addEventListener("mouseleave", () => {
  if (!autoplayTimer) startAutoplay();
});

/* Swipe mobile */
let touchStartX = 0;
let touchEndX = 0;
carousel.addEventListener(
  "touchstart",
  (e) => {
    touchStartX = e.changedTouches[0].screenX;
  },
  {
    passive: true,
  },
);
carousel.addEventListener(
  "touchend",
  (e) => {
    touchEndX = e.changedTouches[0].screenX;
    const diff = touchStartX - touchEndX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) nextSlide();
      else prevSlide();
      restartAutoplay();
    }
  },
  {
    passive: true,
  },
);

/* Teclado */
carousel.addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea,select")) return;
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
  if (e.key === "ArrowLeft") {
    prevSlide();
    restartAutoplay();
  }
  if (e.key === "ArrowRight") {
    nextSlide();
    restartAutoplay();
  }
});

/* Links */
if (panelLink) {
  panelLink.addEventListener("click", (e) => {
    e.preventDefault();
    showToast("Área do painel do Corpo de Bombeiros selecionada.");
  });
}
