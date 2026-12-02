// Efeitos: borda de vidro que acende sob o mouse, contagem de números e aviso (toast).

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- borda do vidro que segue o mouse ----------
export function initSpotlight() {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  let last = null;
  window.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.glass');
    if (last && last !== card) last.classList.remove('is-lit');
    last = card;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
    card.classList.add('is-lit');
  }, { passive: true });
}

// ---------- contagem de números ----------
const running = new WeakMap();
export function countTo(el, to, { suffix = '', duration = 700 } = {}) {
  const from = Number(el.dataset.value || 0);
  el.dataset.value = String(to);
  cancelAnimationFrame(running.get(el));
  if (reduceMotion() || from === to) {
    el.textContent = `${to}${suffix}`;
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - p) ** 3;
    el.textContent = `${Math.round(from + (to - from) * eased)}${suffix}`;
    if (p < 1) running.set(el, requestAnimationFrame(tick));
  };
  running.set(el, requestAnimationFrame(tick));
}

// ---------- aviso ----------
let toastTimer;
export function toast(message) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.replaceChildren();
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-check');
  icon.append(use);
  const text = document.createElement('span');
  text.textContent = message;
  el.append(icon, text);
  el.classList.remove('is-shown');
  void el.offsetWidth;
  el.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-shown'), 2600);
}
