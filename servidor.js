// Servidor local (npm start). Na Vercel não é usado: o site sai de public/ e a API de api/.
// O nome não é server.js de propósito, para a Vercel não tratá-lo como servidor do site inteiro.
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { handleApi, send, DEMO, APP_PASSWORD } from './lib/rotas.js';

const PORT = Number(process.env.PORT) || 3000;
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
  if (await handleApi(req, res)) return;
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método não permitido');
    return await serveStatic(req, res, new URL(req.url, 'http://localhost').pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, 'Erro interno.');
  }
});

server.listen(PORT, () => {
  console.log(`Prospecção rodando em http://localhost:${PORT}`);
  if (DEMO) console.log('  Modo demonstração: defina GOOGLE_PLACES_API_KEY para buscar dados reais.');
  if (!DEMO && !APP_PASSWORD) {
    console.warn('  ATENÇÃO: sem APP_PASSWORD, qualquer pessoa com o link vê a sua base de contatos.');
  }
});
