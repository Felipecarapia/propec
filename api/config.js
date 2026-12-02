import { handleApi } from '../lib/rotas.js';

export default async function handler(req, res) {
  await handleApi(req, res);
}
