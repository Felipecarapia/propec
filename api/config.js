import { handleApi } from '../lib/app.js';

export default async function handler(req, res) {
  await handleApi(req, res);
}
