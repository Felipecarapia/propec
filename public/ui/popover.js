// Posiciona um popover (position: fixed) colado num elemento, abrindo para baixo
// ou para cima conforme o espaço da tela.
export function placePopover(anchor, pop, { width, gap = 8, minHeight = 220, alignTo } = {}) {
  const r = anchor.getBoundingClientRect();
  const a = (alignTo || anchor).getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const w = Math.min(width ?? r.width, vw - 24);
  const left = Math.min(Math.max(12, a.left), vw - w - 12);
  const below = vh - r.bottom - gap - 12;
  const above = r.top - gap - 12;

  pop.style.width = `${w}px`;
  pop.style.left = `${left}px`;
  if (below >= minHeight || below >= above) {
    pop.style.top = `${r.bottom + gap}px`;
    pop.style.bottom = 'auto';
    pop.style.maxHeight = `${Math.max(below, 160)}px`;
    pop.dataset.side = 'bottom';
  } else {
    pop.style.top = 'auto';
    pop.style.bottom = `${vh - r.top + gap}px`;
    pop.style.maxHeight = `${above}px`;
    pop.dataset.side = 'top';
  }
}

// Mantém o popover no lugar enquanto a página rola ou muda de tamanho.
export function followAnchor(update) {
  const opts = { capture: true, passive: true };
  window.addEventListener('scroll', update, opts);
  window.addEventListener('resize', update, opts);
  return () => {
    window.removeEventListener('scroll', update, opts);
    window.removeEventListener('resize', update, opts);
  };
}
