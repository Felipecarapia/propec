import { enhanceSelect } from './ui/select.js';
import { initNichePicker } from './ui/niche-picker.js';
// O nome não é app.js/server.js/index.js de propósito: a Vercel trataria o arquivo como servidor do site.
import { initSpotlight, countTo, toast } from './ui/fx.js';

// ---------- armazenamento local (por navegador) ----------
const KEYS = {
  senha: 'prospec.senha',
  template: 'prospec.template',
  filtros: 'prospec.filtros',
  contatados: 'prospec.contatados',
  ultimaBusca: 'prospec.ultimaBusca',
};

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* cheio ou bloqueado */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};

const DEFAULT_TEMPLATE =
  '{saudacao}! Tudo bem? Estava procurando {nicho} em {regiao} no Google Maps, encontrei {nome} ' +
  'e vi que vocês ainda não têm um site.\n\n' +
  'Eu faço sites para negócios locais: simples, rápidos e com o WhatsApp a um clique para o cliente. ' +
  'Posso te mostrar um exemplo, sem compromisso?';

const DEFAULT_FILTERS = { site: 'sem-ou-rede', nota: '0', aval: 0, ordem: 'avaliacoes', celular: false, ocultar: false };

// ---------- estado ----------
const state = {
  config: { demo: false, needsPassword: false },
  leads: new Map(),
  nextPageToken: null,
  busca: null, // { nicho, regiao }
  filtros: { ...DEFAULT_FILTERS, ...store.get(KEYS.filtros, {}) },
  contatados: store.get(KEYS.contatados, {}),
  pendingAction: null,
};

// ---------- elementos ----------
const $ = (id) => document.getElementById(id);
const els = {
  form: $('searchForm'), nicho: $('nicho'), regiao: $('regiao'), searchBtn: $('searchBtn'),
  demoTag: $('demoTag'), logoutBtn: $('logoutBtn'),
  fSite: document.querySelectorAll('input[name="fSite"]'), fNota: $('fNota'),
  statTotal: $('statTotal'), statSemSite: $('statSemSite'), statContatados: $('statContatados'),
  statPct: $('statPct'), statBar: $('statBar'), statBarFill: $('statBarFill'), fAval: $('fAval'), fOrdem: $('fOrdem'), fCelular: $('fCelular'), fOcultar: $('fOcultar'),
  template: $('template'), vars: $('vars'), resetTemplate: $('resetTemplate'),
  summary: $('summary'), error: $('error'), list: $('list'), empty: $('empty'), loadMore: $('loadMore'),
  gate: $('gate'), gateForm: $('gateForm'), gatePass: $('gatePass'), gateError: $('gateError'),
  leadTpl: $('leadTpl'),
};

const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(id) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

function iniciais(nome) {
  const palavras = nome.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
  return ((palavras[0]?.[0] || '') + (palavras[1]?.[0] || '')).toUpperCase() || '?';
}

// ---------- mensagem ----------
function saudacao(date = new Date()) {
  const h = date.getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

const fmtNota = (n) => (n == null ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

function buildMessage(lead) {
  const vars = {
    saudacao: saudacao(),
    nome: lead.nome,
    nicho: state.busca?.nicho ?? '',
    regiao: state.busca?.regiao ?? '',
    nota: fmtNota(lead.nota),
    avaliacoes: String(lead.avaliacoes ?? 0),
  };
  return els.template.value.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)).trim();
}

const waLink = (lead) => `https://wa.me/${lead.whatsapp}?text=${encodeURIComponent(buildMessage(lead))}`;

// ---------- API ----------
async function api(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      'X-App-Password': store.get(KEYS.senha, ''),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Erro ${res.status}`), { status: res.status });
  return data;
}

// ---------- busca ----------
async function runSearch({ append }) {
  const busca = append ? state.busca : { nicho: els.nicho.value.trim(), regiao: els.regiao.value.trim() };
  if (!busca?.nicho || !busca?.regiao) return;

  setLoading(true, append);
  showError(null);
  try {
    const data = await api('/api/search', { ...busca, pageToken: append ? state.nextPageToken : undefined });
    if (!append) {
      state.leads.clear();
      state.busca = busca;
      store.set(KEYS.ultimaBusca, busca);
    }
    for (const lead of data.results) if (!state.leads.has(lead.id)) state.leads.set(lead.id, lead);
    state.nextPageToken = data.nextPageToken;
    if (data.demo) els.demoTag.hidden = false;
    render({ entering: new Set(data.results.map((l) => l.id)) });
  } catch (err) {
    if (err.status === 401) {
      state.pendingAction = () => runSearch({ append });
      openGate(Boolean(store.get(KEYS.senha, '')));
    } else {
      showError(err.message);
    }
  } finally {
    setLoading(false, append);
  }
}

function setLoading(on, append) {
  els.searchBtn.disabled = on;
  els.loadMore.disabled = on;
  document.body.classList.toggle('is-scanning', on);
  if (append) els.loadMore.textContent = on ? 'Carregando…' : 'Carregar mais 20 negócios';
  else els.searchBtn.querySelector('span').textContent = on ? 'Buscando…' : 'Buscar';
}

function showError(msg) {
  els.error.hidden = !msg;
  els.error.textContent = msg || '';
}

// ---------- filtros ----------
function passaFiltros(lead) {
  const f = state.filtros;
  if (f.site === 'nenhum' && lead.siteTipo !== 'nenhum') return false;
  if (f.site === 'sem-ou-rede' && lead.siteTipo === 'proprio') return false;
  if (Number(f.nota) > 0 && (lead.nota == null || lead.nota < Number(f.nota))) return false;
  if ((lead.avaliacoes || 0) < Number(f.aval || 0)) return false;
  if (f.celular && !lead.celular) return false;
  if (f.ocultar && state.contatados[lead.id]) return false;
  return true;
}

function ordenar(a, b) {
  const o = state.filtros.ordem;
  // Sem site primeiro, depois só rede social, depois site próprio.
  const peso = { nenhum: 0, rede: 1, proprio: 2 };
  const d = peso[a.siteTipo] - peso[b.siteTipo];
  if (d !== 0) return d;
  if (o === 'nota') return (b.nota ?? 0) - (a.nota ?? 0) || b.avaliacoes - a.avaliacoes;
  if (o === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
  return b.avaliacoes - a.avaliacoes;
}

// ---------- render ----------
function render({ entering } = {}) {
  const todos = [...state.leads.values()];
  const visiveis = todos.filter(passaFiltros).sort(ordenar);

  // Resultados recém-chegados entram em cascata.
  let n = 0;
  els.list.replaceChildren(...visiveis.map((lead) => {
    const li = renderLead(lead);
    if (entering?.has(lead.id)) {
      li.classList.add('is-entering');
      li.style.setProperty('--i', String(Math.min(n++, 12)));
    }
    return li;
  }));
  els.loadMore.hidden = !state.nextPageToken;
  renderStats();

  if (!state.busca) {
    els.summary.textContent = '';
    setEmpty('Comece por um nicho e uma região.', 'Por exemplo: estúdios de pilates em Salvador, BA. Clique na setinha para ver os 10 nichos.');
    return;
  }

  els.summary.replaceChildren(
    'Mostrando ',
    strong(visiveis.length),
    ` de ${todos.length} negócios para “${state.busca.nicho}” em ${state.busca.regiao}.`
  );

  if (todos.length === 0) {
    setEmpty('O Google não encontrou nada para essa busca.', 'Tente um termo mais comum (ex.: “salão de beleza” em vez de “esmalteria”) ou uma região maior.');
  } else if (visiveis.length === 0) {
    setEmpty('Nenhum negócio passa nos filtros atuais.', state.nextPageToken
      ? 'Afrouxe os filtros ao lado ou carregue mais resultados.'
      : 'Afrouxe a nota mínima, o número de avaliações ou mostre também quem tem site.');
  } else {
    els.empty.hidden = true;
  }
}

function renderStats() {
  const todos = [...state.leads.values()];
  const semSite = todos.filter((l) => l.siteTipo !== 'proprio').length;
  const contatados = todos.filter((l) => state.contatados[l.id]).length;
  const pct = todos.length ? Math.round((semSite / todos.length) * 100) : 0;
  countTo(els.statTotal, todos.length);
  countTo(els.statSemSite, semSite);
  countTo(els.statContatados, contatados);
  countTo(els.statPct, pct, { suffix: '%', duration: 900 });
  els.statBar.setAttribute('aria-valuenow', String(pct));
  els.statBarFill.style.width = `${pct}%`;
}

function strong(text) {
  const s = document.createElement('strong');
  s.textContent = String(text);
  return s;
}

function setEmpty(title, text) {
  els.empty.hidden = false;
  const t = document.createElement('p');
  t.className = 'empty-title';
  t.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  els.empty.replaceChildren(t, p);
}

function renderLead(lead) {
  const li = els.leadTpl.content.firstElementChild.cloneNode(true);
  li.dataset.id = lead.id;
  const q = (sel) => li.querySelector(sel);

  li.classList.toggle('is-hot', lead.siteTipo !== 'proprio');
  q('.lead-avatar').textContent = iniciais(lead.nome);
  q('.lead-name').textContent = lead.nome;
  q('.lead-addr span').textContent = lead.endereco;

  const rating = q('.lead-rating');
  if (lead.nota != null) {
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = `(${lead.avaliacoes} avaliações)`;
    rating.replaceChildren(icon('i-star'), fmtNota(lead.nota), count);
  } else {
    rating.textContent = 'Sem avaliações';
  }
  if (lead.telefone) q('.lead-phone span').textContent = lead.telefone;
  else q('.lead-phone').hidden = true;

  const siteTag = q('.tag-site');
  siteTag.classList.add(`is-${lead.siteTipo}`);
  if (lead.siteTipo === 'nenhum') {
    siteTag.textContent = 'Sem site';
  } else {
    const a = document.createElement('a');
    a.href = lead.site;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = lead.siteTipo === 'rede' ? `Só ${nomeRede(lead.site)}` : 'Tem site';
    siteTag.replaceChildren(a);
  }
  q('.tag-fixo').hidden = !lead.whatsapp || lead.celular;

  const wa = q('.btn-wa');
  if (lead.whatsapp) {
    wa.href = waLink(lead);
    // Atualiza o link na hora do clique, caso a mensagem tenha sido editada.
    wa.addEventListener('click', () => {
      wa.href = waLink(lead);
      marcarContatado(lead, true);
      toast(`${lead.nome} marcado como contatado`);
    });
  } else {
    wa.hidden = true;
    q('.no-phone').hidden = false;
  }

  const maps = q('.lead-maps');
  if (lead.mapsUrl) maps.href = lead.mapsUrl;
  else maps.hidden = true;

  const previewBtn = q('.js-preview');
  const preview = q('.lead-preview');
  previewBtn.addEventListener('click', () => {
    const open = preview.hidden;
    if (open) q('.preview-text').textContent = buildMessage(lead);
    preview.hidden = !open;
    previewBtn.setAttribute('aria-expanded', String(open));
    previewBtn.textContent = open ? 'Esconder mensagem' : 'Ver mensagem';
  });

  const copyBtn = q('.js-copy');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(buildMessage(lead));
      copyBtn.textContent = 'Mensagem copiada';
      toast('Mensagem copiada');
    } catch {
      copyBtn.textContent = 'Não foi possível copiar. Selecione o texto acima.';
    }
    setTimeout(() => { copyBtn.textContent = 'Copiar mensagem'; }, 2000);
  });

  q('.js-contact').addEventListener('click', () => marcarContatado(lead, !state.contatados[lead.id]));

  aplicarEstadoContato(li, lead);
  return li;
}

function nomeRede(url) {
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  if (host.includes('instagram')) return 'Instagram';
  if (host.includes('facebook') || host.includes('fb.')) return 'Facebook';
  if (host.includes('whatsapp') || host === 'wa.me') return 'WhatsApp';
  if (host.includes('ifood')) return 'iFood';
  if (host.includes('tiktok')) return 'TikTok';
  return 'rede social';
}

function aplicarEstadoContato(li, lead) {
  const info = state.contatados[lead.id];
  li.classList.toggle('is-contacted', Boolean(info));
  const tag = li.querySelector('.tag-contacted');
  tag.hidden = !info;
  if (info) tag.textContent = `Contatado em ${new Date(info.em).toLocaleDateString('pt-BR')}`;
  li.querySelector('.js-contact').textContent = info ? 'Desmarcar contato' : 'Marcar como contatado';
}

function marcarContatado(lead, on) {
  if (on) state.contatados[lead.id] = { em: new Date().toISOString(), nome: lead.nome };
  else delete state.contatados[lead.id];
  store.set(KEYS.contatados, state.contatados);
  // Atualiza só a linha, sem sumir com ela da tela no meio do trabalho.
  const li = els.list.querySelector(`[data-id="${CSS.escape(lead.id)}"]`);
  if (li) aplicarEstadoContato(li, lead);
  renderStats();
}

// ---------- senha ----------
function openGate(wrong) {
  els.gateError.hidden = !wrong;
  els.gatePass.value = '';
  if (!els.gate.open) els.gate.showModal();
  els.gatePass.focus();
}

els.gateForm.addEventListener('submit', (e) => {
  e.preventDefault();
  store.set(KEYS.senha, els.gatePass.value);
  els.gate.close();
  els.logoutBtn.hidden = false;
  const action = state.pendingAction;
  state.pendingAction = null;
  action?.();
});

els.logoutBtn.addEventListener('click', () => {
  store.remove(KEYS.senha);
  els.logoutBtn.hidden = true;
  state.pendingAction = null;
  openGate(false);
});

// ---------- eventos ----------
els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  runSearch({ append: false });
});
els.loadMore.addEventListener('click', () => runSearch({ append: true }));

function syncFiltersFromUI() {
  state.filtros = {
    site: [...els.fSite].find((r) => r.checked)?.value || 'sem-ou-rede',
    nota: els.fNota.value,
    aval: Math.max(0, Number(els.fAval.value) || 0),
    ordem: els.fOrdem.value,
    celular: els.fCelular.checked,
    ocultar: els.fOcultar.checked,
  };
  store.set(KEYS.filtros, state.filtros);
  render();
}
for (const el of [...els.fSite, els.fNota, els.fAval, els.fOrdem, els.fCelular, els.fOcultar]) {
  el.addEventListener(el.type === 'number' ? 'input' : 'change', syncFiltersFromUI);
}

for (const btn of document.querySelectorAll('.stepper button')) {
  btn.addEventListener('click', () => {
    els.fAval.value = String(Math.max(0, (Number(els.fAval.value) || 0) + Number(btn.dataset.step)));
    syncFiltersFromUI();
  });
}

let templateTimer;
els.template.addEventListener('input', () => {
  clearTimeout(templateTimer);
  templateTimer = setTimeout(() => {
    store.set(KEYS.template, els.template.value);
    // Atualiza pré-visualizações abertas.
    for (const li of els.list.querySelectorAll('.lead')) {
      const preview = li.querySelector('.lead-preview');
      if (!preview.hidden) preview.querySelector('.preview-text').textContent = buildMessage(state.leads.get(li.dataset.id));
    }
  }, 250);
});

els.vars.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-var]');
  if (!btn) return;
  const t = els.template;
  const start = t.selectionStart ?? t.value.length;
  const end = t.selectionEnd ?? t.value.length;
  t.setRangeText(btn.dataset.var, start, end, 'end');
  t.focus();
  t.dispatchEvent(new Event('input'));
});

els.resetTemplate.addEventListener('click', () => {
  els.template.value = DEFAULT_TEMPLATE;
  els.template.dispatchEvent(new Event('input'));
});

// Os campos da frase de busca crescem conforme o texto.
function autosize(input) {
  input.size = Math.max(5, (input.value || input.placeholder).length + 1);
}
for (const input of [els.nicho, els.regiao]) input.addEventListener('input', () => autosize(input));

// ---------- início ----------
function hydrateUI() {
  const f = state.filtros;
  for (const r of els.fSite) r.checked = r.value === f.site;
  els.fNota.value = f.nota;
  els.fAval.value = f.aval;
  els.fOrdem.value = f.ordem;
  els.fCelular.checked = f.celular;
  els.fOcultar.checked = f.ocultar;
  els.template.value = store.get(KEYS.template, DEFAULT_TEMPLATE);
  const ultima = store.get(KEYS.ultimaBusca, null);
  if (ultima) {
    els.nicho.value = ultima.nicho;
    els.regiao.value = ultima.regiao;
  }
}

// No celular, filtros e mensagem começam recolhidos para os resultados aparecerem logo.
function setupPanels() {
  const desktop = window.matchMedia('(min-width: 960px)');
  const apply = () => {
    for (const d of document.querySelectorAll('.panel-block')) d.open = desktop.matches;
  };
  apply();
  desktop.addEventListener('change', apply);
}

async function init() {
  setupPanels();
  hydrateUI();
  enhanceSelect(els.fNota, { labelId: 'lblNota' });
  enhanceSelect(els.fOrdem, { labelId: 'lblOrdem' });
  initNichePicker({
    input: els.nicho,
    toggle: $('nicheToggle'),
    onPick: () => {
      autosize(els.nicho);
      if (!els.regiao.value.trim()) els.regiao.focus();
    },
  });
  autosize(els.nicho);
  autosize(els.regiao);
  initSpotlight();
  render();
  try {
    state.config = await api('/api/config');
    els.demoTag.hidden = !state.config.demo;
    if (state.config.needsPassword) {
      els.logoutBtn.hidden = !store.get(KEYS.senha, '');
      if (!store.get(KEYS.senha, '')) openGate(false);
    }
  } catch {
    showError('Não foi possível falar com o servidor. Confira se ele está rodando.');
  }
}

init();
