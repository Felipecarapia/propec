// Dados falsos para testar o site sem chave do Google.
// Os telefones usam DDD 00 (não existe), então o WhatsApp nunca abre conversa com alguém real.
import { classifySite } from './places.js';

const PREFIXOS = ['Espaço', 'Casa', 'Studio', 'Clínica', 'Ateliê', 'Point', 'Center', 'Recanto', 'Oficina', 'Grupo'];
const NOMES = [
  'Santa Luzia', 'Dois Irmãos', 'Bela Vista', 'Sol Nascente', 'Boa Esperança', 'Jardim', 'Do Porto',
  'Três Marias', 'Bom Jesus', 'Itapuã', 'Rio Vermelho', 'Primavera', 'São Jorge', 'Aurora', 'Do Bairro',
  'Família Souza', 'Dona Cida', 'Nova Era', 'Pituba', 'Ondina', 'Barra', 'Liberdade', 'Federação', 'Brotas',
];
const RUAS = ['Rua das Flores', 'Av. Sete de Setembro', 'Rua Chile', 'Av. Oceânica', 'Rua da Paz', 'Travessa do Carmo', 'Av. Paralela', 'Rua Direita'];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const digits = (r, n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');

export function demoSearch({ nicho, regiao, pageToken }) {
  const page = pageToken === 'demo-3' ? 3 : pageToken === 'demo-2' ? 2 : 1;
  const r = rng(hash(`${nicho}|${regiao}|${page}`));
  const cidade = regiao.split(',')[0].trim() || 'Cidade';

  const results = Array.from({ length: 20 }, (_, i) => {
    const nome = `${pick(r, PREFIXOS)} ${pick(r, NOMES)}`;
    const roll = r();
    const site = roll < 0.5 ? null
      : roll < 0.72 ? `https://instagram.com/${nome.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}`
      : `https://www.${nome.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}.com.br`;
    const telRoll = r();
    const mobile = telRoll < 0.6;
    const semTelefone = telRoll > 0.93;
    const local = mobile ? `9${digits(r, 8)}` : `3${digits(r, 7)}`;
    const telefone = semTelefone ? null
      : mobile ? `(00) ${local.slice(0, 5)}-${local.slice(5)}` : `(00) ${local.slice(0, 4)}-${local.slice(4)}`;
    const avaliacoes = Math.floor(r() ** 2 * 400);
    return {
      id: `demo-${page}-${i}-${hash(nome)}`,
      nome,
      endereco: `${pick(r, RUAS)}, ${Math.floor(r() * 2000) + 1} - ${cidade}`,
      telefone,
      whatsapp: semTelefone ? null : `5500${local}`,
      celular: !semTelefone && mobile,
      site,
      siteTipo: classifySite(site),
      nota: avaliacoes === 0 ? null : Math.round((3 + r() * 2) * 10) / 10,
      avaliacoes,
      mapsUrl: null,
    };
  });

  return { results, nextPageToken: page < 3 ? `demo-${page + 1}` : null };
}
