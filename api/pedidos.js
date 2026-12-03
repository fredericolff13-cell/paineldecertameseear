// Fila de pedidos de "Organizar biblioteca" do painel público de certames.
// POST grava um pedido no Vercel Blob; GET devolve a fila.
import { put, list } from '@vercel/blob';

const MAX_LISTA = 300;
const limpa = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // O atualizador roda na página do Compras.gov.br e lê a fila daqui.
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: 'pedidos/', limit: MAX_LISTA });
      const itens = await Promise.all(blobs.map(async b => {
        try { const r = await fetch(b.url, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; }
      }));
      return res.status(200).json(itens.filter(Boolean).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))));
    }
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const id = limpa(b.id, 20), sigla = limpa(b.sigla, 2);
      if (!/^\d{17}$/.test(id) || !['PE', 'DE', 'CE'].includes(sigla)) return res.status(400).json({ erro: 'Certame inválido.' });
      const itens = limpa(b.itens, 200), solicitante = limpa(b.solicitante, 80);
      if (!itens || !solicitante) return res.status(400).json({ erro: 'Informe os itens e o solicitante.' });
      const uid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const pedido = { uid, id, sigla, pregao: Number(b.pregao) || 0, itens, solicitante, obs: limpa(b.obs, 300), criadoEm: new Date().toISOString(), status: 'Solicitado' };
      await put(`pedidos/${uid}.json`, JSON.stringify(pedido), { access: 'public', contentType: 'application/json', addRandomSuffix: true });
      return res.status(201).json(pedido);
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ erro: 'Método não permitido.' });
  } catch (e) {
    return res.status(500).json({ erro: 'Não foi possível acessar a fila agora.' });
  }
}
