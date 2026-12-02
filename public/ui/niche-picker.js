// Campo de nicho com painel de sugestões (combobox acessível).
// Continua aceitando qualquer nicho digitado; a lista só ajuda a escolher.
import { filterNiches } from './niches.js';
import { placePopover, followAnchor } from './popover.js';

let uid = 0;

export function initNichePicker({ input, toggle, onPick }) {
  const pop = document.createElement('div');
  pop.className = 'npop';
  pop.hidden = true;

  const head = document.createElement('div');
  head.className = 'npop-head';
  const title = document.createElement('p');
  title.className = 'npop-title';
  title.textContent = 'Nichos com potencial para vender site';
  const legend = document.createElement('p');
  legend.className = 'npop-legend';
  legend.append(potMeter(3), ' ticket alto e cliente que pesquisa no Google ', potMeter(2), ' muita procura local');
  head.append(title, legend);

  const list = document.createElement('div');
  list.className = 'npop-list';
  list.id = 'nicheList';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Nichos sugeridos');

  pop.append(head, list);
  document.body.append(pop);

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');

  let options = [];
  let active = -1;
  let stopFollow = null;

  function build(query = '') {
    const groups = filterNiches(query);
    list.replaceChildren();
    if (!groups.length) {
      const empty = document.createElement('p');
      empty.className = 'npop-empty';
      empty.textContent = `Nenhum nicho da lista combina com “${query.trim()}”. Pode buscar assim mesmo.`;
      list.append(empty);
    }
    for (const g of groups) {
      const gid = `ngrp-${++uid}`;
      const sec = document.createElement('div');
      sec.className = 'npop-group';
      sec.setAttribute('role', 'group');
      sec.setAttribute('aria-labelledby', gid);
      const h = document.createElement('h3');
      h.id = gid;
      h.textContent = g.nome;
      const why = document.createElement('p');
      why.className = 'npop-why';
      why.textContent = g.motivo;
      const items = document.createElement('div');
      items.className = 'npop-items';
      for (const [nome, pot] of g.itens) {
        const opt = document.createElement('div');
        opt.className = 'npop-opt';
        opt.id = `nopt-${++uid}`;
        opt.setAttribute('role', 'option');
        opt.setAttribute('aria-selected', 'false');
        opt.dataset.value = nome;
        if (nome === input.value.trim()) opt.setAttribute('aria-selected', 'true');
        opt.title = `Potencial ${pot === 3 ? 'alto' : 'bom'}`;
        const label = document.createElement('span');
        label.textContent = nome;
        opt.append(label, potMeter(pot));
        items.append(opt);
      }
      sec.append(h, why, items);
      list.append(sec);
    }
    options = [...list.querySelectorAll('[role="option"]')];
    setActive(-1);
  }

  function place() {
    placePopover(input, pop, { width: 780, gap: 14, minHeight: 300 });
  }

  function open() {
    if (!pop.hidden) return;
    build(); // ao abrir mostra todos; filtra só quando a pessoa digita
    pop.hidden = false;
    place();
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    input.setAttribute('aria-expanded', 'true');
    toggle?.setAttribute('aria-expanded', 'true');
    stopFollow = followAnchor(place);
    requestAnimationFrame(() => pop.classList.add('is-open'));
  }

  function close() {
    if (pop.hidden) return;
    pop.hidden = true;
    pop.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    toggle?.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    stopFollow?.();
  }

  function setActive(i) {
    options[active]?.classList.remove('is-active');
    active = i;
    const opt = options[active];
    if (opt) {
      opt.classList.add('is-active');
      input.setAttribute('aria-activedescendant', opt.id);
      opt.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function pick(opt) {
    input.value = opt.dataset.value;
    close();
    onPick?.(opt.dataset.value);
  }

  input.addEventListener('focus', open);
  input.addEventListener('click', open);
  input.addEventListener('input', () => {
    if (pop.hidden) open();
    build(input.value);
  });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (pop.hidden) open();
      if (!options.length) return;
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      setActive(active < 0 ? (dir > 0 ? 0 : options.length - 1) : (active + dir + options.length) % options.length);
    } else if (e.key === 'Enter' && !pop.hidden && active >= 0) {
      e.preventDefault();
      pick(options[active]);
    } else if (e.key === 'Escape' && !pop.hidden) {
      e.preventDefault();
      close();
    }
  });

  // Clicar no painel não tira o foco do campo.
  pop.addEventListener('mousedown', (e) => e.preventDefault());
  pop.addEventListener('click', (e) => {
    const opt = e.target.closest('[role="option"]');
    if (opt) pick(opt);
  });
  pop.addEventListener('mousemove', (e) => {
    const opt = e.target.closest('[role="option"]');
    if (opt && options.indexOf(opt) !== active) setActive(options.indexOf(opt));
  });

  toggle?.addEventListener('mousedown', (e) => e.preventDefault());
  toggle?.addEventListener('click', () => {
    if (pop.hidden) {
      input.focus();
      open();
    } else close();
  });
}

function potMeter(level) {
  const m = document.createElement('span');
  m.className = 'pot';
  m.dataset.level = String(level);
  m.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) m.append(document.createElement('i'));
  return m;
}
