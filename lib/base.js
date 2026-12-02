// Base local: negócios sem site coletados do Google Maps, guardados em data/base.json.
// Formato: { regioes: { "salvador, ba": { nome, nichos: { "dentistas": { coletadoEm, leads: [...] } } } } }
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { toWhatsappNumber } from './places.js';
// Import estático: a Vercel empacota o JSON junto com as funções, sem depender de caminho em disco.
import dados from '../data/base.json' with { type: 'json' };

// Só usado pelo coletor, rodando no seu computador a partir da pasta do projeto.
const DATA_DIR = path.resolve('data');
const FILE = path.join(DATA_DIR, 'base.json');

export const chave = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

let base = structuredClone(dados);

function salvar() {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(base));
}

const cleanLead = (l) => ({
  id: String(l.id || '').slice(0, 200),
  nome: String(l.nome || 'Sem nome').slice(0, 200),
  categoria: String(l.categoria || '').slice(0, 100),
  endereco: String(l.endereco || '').replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 300),
  telefone: String(l.telefone || '').slice(0, 40),
  nota: typeof l.nota === 'number' ? l.nota : null,
  avaliacoes: Number.isFinite(l.avaliacoes) ? l.avaliacoes : 0,
  mapsUrl: /^https:\/\/www\.google\.com\/maps\//.test(l.mapsUrl || '') ? l.mapsUrl.slice(0, 500)
    : /^ChIJ[\w-]+$/.test(l.id || '') ? `https://www.google.com/maps/place/?q=place_id:${l.id}` : null,
});

export function importar({ nicho, regiao, leads }) {
  const r = chave(regiao);
  const n = chave(nicho);
  if (!r || !n || !Array.isArray(leads)) throw Object.assign(new Error('Dados inválidos'), { status: 400 });
  base.regioes[r] ??= { nome: regiao, nichos: {} };
  const limpos = leads.slice(0, 500).map(cleanLead).filter((l) => l.id && l.telefone);
  base.regioes[r].nichos[n] = { nome: nicho, coletadoEm: new Date().toISOString(), leads: limpos };
  salvar();
  return limpos.length;
}

// Acha a região salva cujo nome aparece no que o usuário digitou (ex.: "Salvador" casa com "salvador, ba").
function acharRegiao(regiao) {
  const r = chave(regiao);
  if (base.regioes[r]) return base.regioes[r];
  for (const [k, v] of Object.entries(base.regioes)) {
    const cidade = k.split(' ')[0];
    if (r.includes(k) || k.includes(r) || r.split(' ')[0] === cidade) return v;
  }
  return null;
}

export function buscarNaBase({ nicho, regiao }) {
  const reg = acharRegiao(regiao);
  const item = reg?.nichos[chave(nicho)];
  if (!item) return null;
  return {
    coletadoEm: item.coletadoEm,
    results: item.leads.map((l) => {
      const wa = toWhatsappNumber(l.telefone);
      return {
        id: l.id,
        nome: l.nome,
        endereco: l.endereco.replace(/^[^\p{L}\p{N}]+/u, ''),
        telefone: l.telefone,
        whatsapp: wa.number,
        celular: wa.mobile,
        site: null,
        siteTipo: 'nenhum',
        nota: l.nota,
        avaliacoes: l.avaliacoes,
        mapsUrl: l.mapsUrl,
      };
    }),
    nextPageToken: null,
  };
}

export function resumoBase() {
  return Object.values(base.regioes).map((r) => ({
    regiao: r.nome,
    nichos: Object.values(r.nichos).map((n) => ({ nicho: n.nome, total: n.leads.length })),
  }));
}
