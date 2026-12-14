// =====================================================================
// /api/cupom: lê a foto de um cupom fiscal com IA (Claude) e devolve
// a loja, a data, o total e os itens (nome, quantidade, preços).
//
// Precisa da variável de ambiente ANTHROPIC_API_KEY na Vercel
// (Settings > Environment Variables). Opcional: CUPOM_MODELO.
// Só atende quem está logado no ComprasTech (confere o token no Supabase)
// e respeita os limites de uso guardados no banco (supabase/cupom.sql):
// por pessoa por dia e por mês, do site inteiro por dia, e o liga/desliga.
// =====================================================================

const SUPABASE_URL = 'https://wkgnktarmdazanmufuuw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndrZ25rdGFybWRhemFubXVmdXV3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDI0NDAsImV4cCI6MjExMjIxODQ0MH0.Hn4yQqcCivHgOGt21UaEHYO0PcG5ji19zfzo645AZP0';
const MODELO = process.env.CUPOM_MODELO || 'claude-haiku-5-5';

const PEDIDO = `Esta é a foto de um cupom fiscal de compra no Brasil (supermercado, farmácia, padaria...).
Extraia os produtos comprados e responda APENAS com um JSON, sem nenhum texto antes ou depois, neste formato:
{"loja":"nome da loja","data":"dd/mm/aaaa","total":0.00,"desconto":0.00,"itens":[{"cupom":"descrição exatamente como está no cupom","nome":"nome simples, como alguém escreveria numa lista de compras (ex.: Leite integral, Arroz, Detergente, Banana)","marca":"marca, se der pra saber, ou vazio","qtd":1,"un":"UN","unit":0.00,"valor":0.00}]}
Regras:
- "total" é o valor pago (valor a pagar), "desconto" é o desconto total do cupom (0 se não houver).
- "qtd" é a quantidade (pode ser fracionada, ex.: 0.856 para kg), "un" é a unidade (UN, KG, L, PCT...).
- "unit" é o preço unitário e "valor" é o valor total do item; se o item tiver desconto próprio, desconte no "valor".
- Use ponto como separador decimal e números, não textos.
- Ignore pagamento, troco, impostos, CPF e mensagens.
- Se a foto não for de um cupom ou estiver ilegível, responda {"erro":"explique em poucas palavras"}.`;

const n = (v) => { const x = typeof v === 'number' ? v : parseFloat(String(v || '').replace(',', '.')); return isFinite(x) && x >= 0 ? Math.round(x * 1000) / 1000 : 0; };
const t = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

async function leCorpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const partes = [];
  for await (const p of req) partes.push(p);
  return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(503).json({ erro: 'A leitura de cupom ainda não foi ativada neste site.' });
  }

  // 1. Só quem está logado
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ erro: 'Entre na sua conta pra ler cupons.' });
  try {
    const u = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
    if (!u.ok) return res.status(401).json({ erro: 'Sua sessão expirou. Saia e entre de novo.' });
  } catch (e) {
    return res.status(502).json({ erro: 'Não deu pra conferir seu login agora. Tente de novo.' });
  }

  // 2. A foto
  let corpo;
  try { corpo = await leCorpo(req); } catch (e) { return res.status(400).json({ erro: 'Foto inválida.' }); }
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(corpo.imagem || ''));
  if (!m) return res.status(400).json({ erro: 'Mande a foto do cupom em JPG ou PNG.' });
  if (m[2].length > 4_000_000) return res.status(413).json({ erro: 'Foto grande demais. Tente de novo.' });

  // 3. Reserva uma leitura dentro dos limites (antes de gastar com a IA)
  let saldo;
  try {
    const rr = await fetch(SUPABASE_URL + '/rest/v1/rpc/cupom_reservar', {
      method: 'POST', body: '{}', signal: AbortSignal.timeout(8000),
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    });
    const dr = await rr.json().catch(() => ({}));
    if (!rr.ok) return res.status(429).json({ erro: (dr && dr.message) || 'Limite de leituras atingido.' });
    saldo = dr;
  } catch (e) {
    return res.status(502).json({ erro: 'Não deu pra conferir seus limites agora. Tente de novo.' });
  }

  // 4. Pergunta pra IA
  let resposta;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(40000),
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 4000,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
          { type: 'text', text: PEDIDO },
        ] }],
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      const msg = (d && d.error && d.error.message) || '';
      console.error('anthropic', r.status, msg);
      return res.status(502).json({ erro: /credit|billing|balance/i.test(msg) ? 'A leitura de cupom está sem créditos de IA no momento.' : 'A IA não conseguiu ler agora. Tente de novo.' });
    }
    resposta = (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  } catch (e) {
    return res.status(504).json({ erro: 'A leitura demorou demais. Tente de novo com uma foto mais nítida.' });
  }

  // 5. Confere o JSON
  let j;
  try { j = JSON.parse(resposta.slice(resposta.indexOf('{'), resposta.lastIndexOf('}') + 1)); } catch (e) {
    return res.status(422).json({ erro: 'Não consegui entender esse cupom. Tente uma foto mais reta e iluminada.' });
  }
  if (j.erro) return res.status(422).json({ erro: t(j.erro, 160) });
  const itens = (Array.isArray(j.itens) ? j.itens : []).slice(0, 200).map((i) => ({
    cupom: t(i.cupom, 80), nome: t(i.nome || i.cupom, 60), marca: t(i.marca, 40),
    qtd: n(i.qtd) || 1, un: t(i.un, 6).toUpperCase() || 'UN', unit: n(i.unit), valor: n(i.valor),
  })).filter((i) => i.nome);
  if (!itens.length) return res.status(422).json({ erro: 'Não achei itens nessa foto. Pegue o cupom inteiro, bem de perto.' });
  res.status(200).json({ loja: t(j.loja, 80), data: t(j.data, 20), total: n(j.total), desconto: n(j.desconto), itens,
    restam_dia: saldo && saldo.restam_dia });
};
