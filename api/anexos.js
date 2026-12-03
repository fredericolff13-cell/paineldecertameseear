// Autoriza o atualizador a enviar os anexos dos fornecedores para o Vercel Blob (upload direto do navegador).
// Só libera quem apresenta um token do GitHub com permissão de escrita no repositório do painel.
import { handleUpload } from '@vercel/blob/client';

const REPO = 'fredericolff13-cell/paineldecertameseear';
const cache = new Map();

async function podeEscrever(gh) {
  if (!gh || typeof gh !== 'string' || gh.length > 400) return false;
  const c = cache.get(gh);
  if (c && Date.now() - c.t < 10 * 60 * 1000) return c.ok;
  let ok = false;
  try {
    const r = await fetch('https://api.github.com/repos/' + REPO, { headers: { Authorization: 'Bearer ' + gh, Accept: 'application/vnd.github+json' } });
    if (r.ok) { const j = await r.json(); ok = !!(j.permissions && (j.permissions.push || j.permissions.admin)); }
  } catch { ok = false; }
  cache.set(gh, { ok, t: Date.now() });
  return ok;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let gh = '';
        try { gh = JSON.parse(clientPayload || '{}').gh || ''; } catch { gh = ''; }
        if (!(await podeEscrever(gh))) throw new Error('Sem permissão para enviar anexos.');
        if (!/^anexos\//.test(pathname)) throw new Error('Caminho inválido.');
        return { maximumSizeInBytes: 200 * 1024 * 1024, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {}
    });
    return res.status(200).json(json);
  } catch (e) {
    return res.status(400).json({ error: e && e.message ? e.message : 'Falha no envio.' });
  }
}
