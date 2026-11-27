(async () => {
const estadoPagina = document.getElementById("estadoPaginaInicial");
try {
  await AQ.authReady;
} catch (erro) {
  if (erro.code !== "painel_do_perfil") estadoPagina.textContent = AQ.auth.message(erro);
  return;
}
document.getElementById("paginaInicial").hidden = false;
estadoPagina.remove();
lucide.createIcons();

const toast = document.getElementById("toast");
const mainNav = document.getElementById("mainNav");
const menuBtn = document.getElementById("menuBtn");

/* Toast */
function showToast(msg){
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

/* Menu mobile */
function closeMenu(){
  mainNav.classList.remove("open");
  menuBtn.setAttribute("aria-expanded", "false");
}
menuBtn.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
});
mainNav.querySelectorAll("a").forEach(a => a.addEventListener("click", closeMenu));
window.addEventListener("resize", () => { if(window.innerWidth > 800) closeMenu(); });

/* =========================
   CARROSSEL (corrigido)
   ========================= */
const slides      = document.querySelectorAll("#slides .slide");
const dotsWrap    = document.getElementById("dots");
const prevBtn     = document.getElementById("prevBtn");
const nextBtn     = document.getElementById("nextBtn");
const carousel    = document.getElementById("carousel");
let currentIndex  = 0;
let autoplayTimer = null;
const AUTOPLAY_MS = 10000;
let carrosselVisivel = !("IntersectionObserver" in window);
const movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)");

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
function goToSlide(index){
  currentIndex = (index + slides.length) % slides.length;
  const imagem = slides[currentIndex].querySelector("img[data-src]");
  if (imagem) {
    imagem.src = imagem.dataset.src;
    imagem.removeAttribute("data-src");
  }
  slides.forEach((s, i) => s.classList.toggle("active", i === currentIndex));
  dots.forEach((d, i) => d.classList.toggle("active", i === currentIndex));
}
function nextSlide(){ goToSlide(currentIndex + 1); }
function prevSlide(){ goToSlide(currentIndex - 1); }

nextBtn.addEventListener("click", () => { nextSlide(); restartAutoplay(); });
prevBtn.addEventListener("click", () => { prevSlide(); restartAutoplay(); });

/* Autoplay — sempre garante apenas 1 timer */
function startAutoplay(){
  stopAutoplay();
  if (!carrosselVisivel || document.hidden || movimentoReduzido.matches ||
      document.documentElement.dataset.a11yMotion === "true") return;
  autoplayTimer = setInterval(() => {
    goToSlide(currentIndex + 1);
  }, AUTOPLAY_MS);
}
function stopAutoplay(){
  if(autoplayTimer){
    clearInterval(autoplayTimer);
    autoplayTimer = null;
  }
}
function restartAutoplay(){
  stopAutoplay();
  startAutoplay();
}

if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entrada]) => {
    carrosselVisivel = entrada.isIntersecting;
    restartAutoplay();
  }, { threshold: 0.5 }).observe(carousel);
} else startAutoplay();
document.addEventListener("visibilitychange", restartAutoplay);
movimentoReduzido.addEventListener("change", restartAutoplay);
new MutationObserver(restartAutoplay).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-a11y-motion"]
});

/* Pausa no hover */
carousel.addEventListener("mouseenter", stopAutoplay);
carousel.addEventListener("mouseleave", () => {
  if(!autoplayTimer) startAutoplay();
});

/* Swipe mobile */
let touchStartX = 0;
let touchEndX   = 0;
carousel.addEventListener("touchstart", (e) => {
  touchStartX = e.changedTouches[0].screenX;
}, { passive: true });
carousel.addEventListener("touchend", (e) => {
  touchEndX = e.changedTouches[0].screenX;
  const diff = touchStartX - touchEndX;
  if(Math.abs(diff) > 50){
    if(diff > 0) nextSlide();
    else prevSlide();
    restartAutoplay();
  }
}, { passive: true });

/* Teclado */
document.addEventListener("keydown", (e) => {
  if(e.key === "ArrowLeft"){  prevSlide(); restartAutoplay(); }
  if(e.key === "ArrowRight"){ nextSlide(); restartAutoplay(); }
});

AQ.configurarAcessoBombeiros(showToast);

})();
