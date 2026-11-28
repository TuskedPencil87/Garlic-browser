'use strict';

/* Pelado por capas.
 *
 * Cada nivel añade una restricción sobre la anterior. Las reglas se inyectan
 * como CSS con una clave estable por pestaña: al bajar de nivel se retira la
 * capa correspondiente y el documento queda como estaba. No se muta el DOM.
 *
 * Niveles:
 *   0  Sin pelado.
 *   1  Sin CSS complejo: animaciones, transiciones, filtros, sombras, gradientes,
 *      posiciones fijas/pegajosas, transformaciones y tipografías descargadas.
 *   2  Sin animaciones de JS: se detienen <video>, <audio>, <marquee> y se
 *      neutralizan eventos de temporizador y de movimiento del ratón.
 *   3  Solo HTML + JS esencial: se ocultan scripts visuales y elementos no
 *      semánticos; se mantiene el acceso al contenido y a los controles.
 */

const LEVELS = [
  {
    id: 0,
    name: 'Original',
    short: 'Original',
    description: 'La página se muestra sin restricciones.'
  },
  {
    id: 1,
    name: 'Sin CSS complejo',
    short: 'CSS simple',
    description: 'Se eliminan animaciones, efectos, gradientes, sombras y fuentes externas.'
  },
  {
    id: 2,
    name: 'Sin animación JS',
    short: 'Sin movimiento',
    description: 'Se detienen vídeos y temporizadores; no hay efectos por movimiento.'
  },
  {
    id: 3,
    name: 'HTML + JS esencial',
    short: 'Esencial',
    description: 'Solo contenido semántico y controles; sin decoración ni scripts visuales.'
  }
];

const STYLE = {
  1: `
    *, *::before, *::after {
      animation: none !important;
      transition: none !important;
      scroll-behavior: auto !important;
      transform: none !important;
      perspective: none !important;
      filter: none !important;
      backdrop-filter: none !important;
      box-shadow: none !important;
      text-shadow: none !important;
      mix-blend-mode: normal !important;
      clip-path: none !important;
      mask: none !important;
      -webkit-mask: none !important;
      will-change: auto !important;
      background-image: none !important;
    }
    [class*="ad-"], [class*="-ad"], [id*="ad-"], [id*="-ad"],
    [class*="popup"], [id*="popup"], [class*="overlay"], [id*="overlay"],
    [class*="cookie-banner"], [id*="cookie-banner"],
    [aria-label*="Cookie"] { display: none !important; }
    @font-face { font-family: garlic-blocked !important; src: local("Arial") !important; }
  `,
  2: `
    video, audio, marquee, canvas, svg[class*="animation"], [class*="carousel"],
    [id*="carousel"], [class*="slider"], [id*="slider"],
    [class*="spinner"], [id*="spinner"] { display: none !important; }
    body { overflow: auto !important; }
  `,
  3: `
    /* Quita todo el CSS del autor: queda el HTML con sus estilos por defecto
       y el JavaScript esencial que la página todavía necesite. */
    html, body, body * {
      all: revert !important;
      animation: none !important;
      transition: none !important;
      filter: none !important;
      transform: none !important;
    }
    iframe, object, embed, video, audio, marquee, canvas,
    [class*="ad-"], [class*="-ad"], [id*="ad-"], [id*="-ad"],
    [class*="popup"], [id*="popup"], [class*="overlay"], [id*="overlay"],
    [class*="cookie-banner"], [id*="cookie-banner"] { display: none !important; }
  `
};

// Se ejecuta antes de cualquier script de la página (runAt: 'document_start').
// No elimina nada: solo desactiva comportamientos, para que bajar de nivel
// pueda restaurar el documento original sin recargar.
const SCRIPT = `
(function () {
  const key = '__garlicPeelLevel';
  let level = 0;
  try { level = __GARLIC_INITIAL_LEVEL__; } catch (_) {}
  const active = () => level > 0;
  const blocked = (fn) => function () {
    if (active()) return undefined;
    return fn.apply(this, arguments);
  };

  const pause = () => {
    document.querySelectorAll('video, audio').forEach((node) => {
      if (!node.paused) { try { node.pause(); } catch (_) {} }
    });
    document.querySelectorAll('marquee').forEach((node) => {
      if (node.stop) { try { node.stop(); } catch (_) {} }
    });
  };

  window.addEventListener('DOMContentLoaded', () => { if (level >= 2) pause(); }, true);
  document.addEventListener('visibilitychange', () => { if (active()) pause(); }, true);

  window.setTimeout = blocked(window.setTimeout.bind(window));
  window.setInterval = blocked(window.setInterval.bind(window));
  window.requestAnimationFrame = blocked(window.requestAnimationFrame.bind(window));
  window.requestIdleCallback = blocked((window.requestIdleCallback || function () {}).bind(window));

  const originalPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (level >= 2) return Promise.resolve();
    return originalPlay.apply(this, arguments);
  };

  const originalOn = window.addEventListener;
  window.addEventListener = function (type) {
    if (active() && /^(mousemove|pointermove|touchmove|scroll|wheel|resize)$/i.test(type)) {
      return undefined;
    }
    return originalOn.apply(this, arguments);
  };

  window.__garlicSetPeel = function (next) {
    level = Math.max(0, Math.min(3, Number(next) || 0));
    window[key] = level;
    if (level >= 2) pause();
  };
  window.__garlicSetPeel(level);
})();
`;

function clamp(level) {
  const value = Number(level);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(3, Math.round(value)));
}

function levels() {
  return LEVELS.map((level) => ({ ...level }));
}

function describe(level) {
  const found = LEVELS.find((item) => item.id === clamp(level));
  return found || LEVELS[0];
}

function cssFor(level) {
  const safe = clamp(level);
  const parts = [];
  for (let n = 1; n <= safe; n += 1) if (STYLE[n]) parts.push(STYLE[n]);
  return parts.join('\n');
}

// Se conserva una clave por nivel para poder retirar cada capa por separado.
function keyFor(tabId, level) {
  const tag = /^\d+$/.test(String(level)) ? clamp(level) : String(level);
  return `garlic-peel-${tabId}-level-${tag}-v2`;
}

function preloadScript() {
  return SCRIPT;
}

module.exports = {
  LEVELS,
  clamp,
  levels,
  describe,
  cssFor,
  keyFor,
  preloadScript
};
