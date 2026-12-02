import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { searchPlaces, PlacesError } from './lib/places.js';
import { demoSearch } from './lib/demo.js';
import { importar, buscarNaBase, resumoBase } from './lib/base.js';

const PORT = Number(process.env.PORT) || 3000;
const API_KEY = process.env.GOOGLE_PLACES_API_KEY?.trim() || '';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const RATE_LIMIT = Number(process.env.RATE_LIMIT) || 40;
const RATE_WINDOW_MS = 10 * 60 * 1000;
// Com base coletada e sem chave do Google, o app mostra só o que está na base (sem dados falsos).
const TEM_BASE = resumoBase().some((r) => r.nichos.length);
const DEMO = !API_KEY && !TEM_BASE;

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': [
    "default-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
};

// ---------- helpers ----------

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
}

function readJsonBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('Corpo da requisição grande demais'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(Object.assign(new Error('JSON inválido'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
function passwordOk(given) {
  if (!APP_PASSWORD) return true;
  return crypto.timingSafeEqual(sha(given ?? ''), sha(APP_PASSWORD));
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  return (typeof fwd === 'string' && fwd.split(',')[0].trim()) || req.socket.remoteAddress || '?';
}

const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, ts] of hits) if (!ts.some((t) => now - t < RATE_WINDOW_MS)) hits.delete(ip);
}, RATE_WINDOW_MS).unref();

const cleanText = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 100) : '');

// ---------- rotas ----------

async function handleSearch(req, res) {
  if (!passwordOk(req.headers['x-app-password'])) {
    return sendJson(res, 401, { error: 'Senha incorreta.' });
  }
  if (rateLimited(clientIp(req))) {
    return sendJson(res, 429, { error: 'Muitas buscas seguidas. Espere alguns minutos e tente de novo.' });
  }

  const body = await readJsonBody(req);
  const nicho = cleanText(body.nicho);
  const regiao = cleanText(body.regiao);
  const pageToken = typeof body.pageToken === 'string' ? body.pageToken.slice(0, 2000) : undefined;
  if (!nicho || !regiao) {
    return sendJson(res, 400, { error: 'Preencha o nicho e a região.' });
  }

  const daBase = buscarNaBase({ nicho, regiao });
  if (daBase) return sendJson(res, 200, { demo: false, fonte: 'base', ...daBase });

  if (!API_KEY && TEM_BASE) {
    const nichos = resumoBase().flatMap((r) => r.nichos.map((n) => n.nicho));
    return sendJson(res, 404, { error: `Esse nicho ainda não foi coletado. Disponíveis: ${nichos.join(', ')}.` });
  }

  if (DEMO) {
    return sendJson(res, 200, { demo: true, ...demoSearch({ nicho, regiao, pageToken }) });
  }

  try {
    const data = await searchPlaces({ apiKey: API_KEY, query: `${nicho} em ${regiao}`, pageToken });
    return sendJson(res, 200, { demo: false, ...data });
  } catch (err) {
    if (err instanceof PlacesError) {
      console.error('[places]', err.status, err.message);
      const status = err.status === 429 ? 429 : 502;
      return sendJson(res, status, { error: `Erro na busca do Google: ${err.message}` });
    }
    throw err;
  }
}

// Recebe o que o coletor do Google Maps extraiu. Só aceita chamadas desta própria máquina.
const isLoopback = (ip) => ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
const IMPORT_ORIGIN = 'https://www.google.com';
async function handleImport(req, res) {
  const cors = { 'Access-Control-Allow-Origin': IMPORT_ORIGIN, 'Access-Control-Allow-Private-Network': 'true',
    'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' };
  if (!isLoopback(req.socket.remoteAddress) || req.headers['x-forwarded-for']) return sendJson(res, 403, { error: 'Proibido.' });
  if (req.method === 'OPTIONS') return send(res, 204, undefined, cors);
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST.' });
  const body = await readJsonBody(req, 2_000_000);
  const total = importar({ nicho: cleanText(body.nicho), regiao: cleanText(body.regiao), leads: body.leads });
  send(res, 200, JSON.stringify({ ok: true, total }), { 'Content-Type': 'application/json; charset=utf-8', ...cors });
}

async function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'Proibido');
  try {
    const data = await readFile(file);
    const ext = path.extname(file).toLowerCase();
    send(res, 200, req.method === 'HEAD' ? undefined : data, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
  } catch {
    send(res, 404, 'Não encontrado', { 'Content-Type': 'text/plain; charset=utf-8' });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');

    if (pathname === '/api/config' && req.method === 'GET') {
      return sendJson(res, 200, { demo: DEMO, needsPassword: Boolean(APP_PASSWORD) });
    }
    if (pathname === '/api/search') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST.' });
      return await handleSearch(req, res);
    }
    if (pathname === '/api/import') return await handleImport(req, res);
    if (pathname === '/api/base' && req.method === 'GET') return sendJson(res, 200, { regioes: resumoBase() });
    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Rota não encontrada.' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método não permitido');
    return await serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, err.status || 500, { error: err.status ? err.message : 'Erro interno.' });
  }
});

server.listen(PORT, () => {
  console.log(`Prospecção rodando em http://localhost:${PORT}`);
  if (DEMO) console.log('  Modo demonstração: defina GOOGLE_PLACES_API_KEY para buscar dados reais.');
  if (!DEMO && !APP_PASSWORD) {
    console.warn('  ATENÇÃO: sem APP_PASSWORD, qualquer pessoa com o link vê a sua base de contatos.');
  }
});
