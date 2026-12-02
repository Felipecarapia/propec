// Troca um <select> nativo por um seletor neon acessível.
// O <select> continua existindo (escondido) como fonte da verdade: quem escuta
// "change" nele não precisa saber da troca.
import { placePopover, followAnchor } from './popover.js';

let uid = 0;
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l4.5 4.5 10.5-10.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function enhanceSelect(select, { labelId } = {}) {
  const id = ++uid;
  select.classList.add('nselect-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nselect-btn';
  btn.id = `nsel-btn-${id}`;
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  if (labelId) btn.setAttribute('aria-labelledby', `${labelId} ${btn.id}`);
  const value = document.createElement('span');
  value.className = 'nselect-value';
  btn.append(value);
  btn.insertAdjacentHTML('beforeend', CHEVRON);
  select.after(btn);

  const list = document.createElement('ul');
  list.className = 'nselect-list';
  list.id = `nsel-list-${id}`;
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;
  if (labelId) list.setAttribute('aria-labelledby', labelId);
  list.hidden = true;
  btn.setAttribute('aria-controls', list.id);

  const opts = [...select.options].map((o, i) => {
    const li = document.createElement('li');
    li.id = `nsel-${id}-${i}`;
    li.setAttribute('role', 'option');
    li.dataset.index = String(i);
    const text = document.createElement('span');
    text.textContent = o.textContent;
    li.append(text);
    li.insertAdjacentHTML('beforeend', CHECK);
    list.append(li);
    return li;
  });
  document.body.append(list);

  let active = -1;
  let stopFollow = null;

  function refresh() {
    value.textContent = select.options[select.selectedIndex]?.textContent ?? '';
    opts.forEach((li, i) => li.setAttribute('aria-selected', String(i === select.selectedIndex)));
  }

  function setActive(i) {
    opts[active]?.classList.remove('is-active');
    active = Math.max(0, Math.min(opts.length - 1, i));
    opts[active].classList.add('is-active');
    list.setAttribute('aria-activedescendant', opts[active].id);
    opts[active].scrollIntoView({ block: 'nearest' });
  }

  const place = () => placePopover(btn, list, { minHeight: 160 });

  function open() {
    list.hidden = false;
    place();
    btn.setAttribute('aria-expanded', 'true');
    btn.classList.add('is-open');
    setActive(select.selectedIndex);
    list.focus({ preventScroll: true });
    stopFollow = followAnchor(place);
    document.addEventListener('pointerdown', onOutside, true);
    requestAnimationFrame(() => list.classList.add('is-open'));
  }

  function close(focusBtn = true) {
    if (list.hidden) return;
    list.hidden = true;
    list.classList.remove('is-open');
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.remove('is-open');
    stopFollow?.();
    document.removeEventListener('pointerdown', onOutside, true);
    if (focusBtn) btn.focus({ preventScroll: true });
  }

  function choose(i) {
    if (i !== select.selectedIndex) {
      select.selectedIndex = i;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    refresh();
    close();
  }

  function onOutside(e) {
    if (!list.contains(e.target) && !btn.contains(e.target)) close(false);
  }

  btn.addEventListener('click', () => (list.hidden ? open() : close()));
  btn.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      open();
    }
  });

  list.addEventListener('keydown', (e) => {
    const keys = {
      ArrowDown: () => setActive(active + 1),
      ArrowUp: () => setActive(active - 1),
      Home: () => setActive(0),
      End: () => setActive(opts.length - 1),
      Enter: () => choose(active),
      ' ': () => choose(active),
      Escape: () => close(),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    } else if (e.key === 'Tab') {
      close(false);
    }
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) choose(Number(li.dataset.index));
  });
  list.addEventListener('mousemove', (e) => {
    const li = e.target.closest('[role="option"]');
    if (li && Number(li.dataset.index) !== active) setActive(Number(li.dataset.index));
  });

  select.addEventListener('change', refresh);
  refresh();
  return { refresh };
}
