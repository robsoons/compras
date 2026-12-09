// =====================================================================
// /api/nfce?u=<conteúdo do QR Code do cupom>
// Busca a NFC-e na consulta pública da Secretaria da Fazenda e devolve
// a loja, a data, o total e os itens (nome, quantidade, unidade, preços).
// Só consulta endereços oficiais das Fazendas (lista abaixo).
// =====================================================================

// Endereços de consulta aceitos (começamos por SC; outros estados podem entrar aqui)
const HOSTS = [
  'sat.sef.sc.gov.br',            // Santa Catarina
  'www.sefaz.rs.gov.br', 'dfe-portal.svrs.rs.gov.br', // RS / SVRS
  'www.fazenda.pr.gov.br',        // PR
  'www.nfce.fazenda.sp.gov.br',   // SP
  'portalsped.fazenda.mg.gov.br', // MG
];

const ent = (s) => String(s)
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
const texto = (html) => ent(String(html).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d|table)>/gi, '\n').replace(/<[^>]+>/g, ' '))
  .replace(/[ \t\r]+/g, ' ').replace(/\n\s+/g, '\n').trim();
const num = (s) => {
  if (s == null) return 0;
  s = String(s).replace(/[^\d,.-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = parseFloat(s);
  return isFinite(v) ? v : 0;
};
const limpa = (s) => texto(s).replace(/\s+/g, ' ').trim();

// Formato do portal padrão da NFC-e (usado por SC e vários estados):
// <span class="txtTit">NOME</span> ... <span class="Rqtd">Qtde.:1</span> <span class="RUN">UN: UN</span>
// <span class="RvlUnit">Vl. Unit.: 8,49</span> ... <span class="valor">8,49</span>
function portalPadrao(html) {
  const blocos = html.split(/<tr[^>]*id="Item[^"]*"[^>]*>/i).slice(1);
  const partes = blocos.length ? blocos : html.split(/(?=<span[^>]*class="txtTit[^"]*"[^>]*>)/i).slice(1);
  const itens = [];
  for (const b of partes) {
    const nome = (b.match(/class="txtTit[^"]*"[^>]*>([\s\S]*?)<\/span>/i) || [])[1];
    if (!nome) continue;
    const qtd = (b.match(/class="Rqtd"[^>]*>([\s\S]*?)<\/span>/i) || [])[1];
    const un = (b.match(/class="RUN"[^>]*>([\s\S]*?)<\/span>/i) || [])[1];
    const unit = (b.match(/class="RvlUnit"[^>]*>([\s\S]*?)<\/span>/i) || [])[1];
    const valor = (b.match(/class="valor"[^>]*>([\s\S]*?)<\/span>/i) || [])[1];
    itens.push({
      nome: limpa(nome),
      qtd: num(limpa(qtd || '').replace(/Qtde\.?:?/i, '')) || 1,
      un: limpa(un || '').replace(/UN:?/i, '').trim().toUpperCase() || 'UN',
      unit: num(limpa(unit || '').replace(/Vl\.?\s*Unit\.?:?/i, '')),
      valor: num(limpa(valor || '')),
    });
  }
  return itens;
}

// Reserva: lê o texto da página procurando "Qtde.: … UN: … Vl. Unit.: … Vl. Total …"
function porTexto(t) {
  const itens = [];
  const re = /([^\n]{3,120}?)\s*(?:\(C[óo]digo:?\s*[\w.-]+\s*\))?\s*Qtde\.?:?\s*([\d.,]+)\s*UN:?\s*([A-Za-z]{1,6})\s*Vl\.?\s*Unit\.?:?\s*([\d.,]+)\s*Vl\.?\s*Total:?\s*([\d.,]+)/g;
  let m;
  while ((m = re.exec(t))) {
    itens.push({ nome: m[1].trim(), qtd: num(m[2]) || 1, un: m[3].toUpperCase(), unit: num(m[4]), valor: num(m[5]) });
  }
  return itens;
}

// Reserva 2: tabela de produtos (página de detalhes da NF-e/NFC-e: Descrição | Qtd. | Unidade | Valor)
function porTabela(html) {
  const itens = [];
  const linhas = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  for (const tr of linhas) {
    const cel = (tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || []).map(limpa).filter(Boolean);
    if (cel.length < 4) continue;
    // [n, descrição, qtd, un, valor] ou [descrição, qtd, un, valor]
    const k = /^\d{1,3}$/.test(cel[0]) ? 1 : 0;
    const [nome, q, un, v] = cel.slice(k, k + 4);
    if (!/[A-Za-z]{3}/.test(nome) || !/^[\d.,]+$/.test(q) || !/^[A-Za-z]{1,6}$/.test(un) || !/^[\d.,]+$/.test(v)) continue;
    const qtd = num(q) || 1, valor = num(v);
    itens.push({ nome, qtd, un: un.toUpperCase(), unit: qtd ? Math.round((valor / qtd) * 100) / 100 : valor, valor });
  }
  return itens;
}

function cabecalho(html, t) {
  const loja = limpa((html.match(/id="u20"[^>]*>([\s\S]*?)<\/div>/i) || html.match(/class="txtTopo"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || '')
    || ((t.match(/Raz[ãa]o Social\s*:?\s*([^\n]+)/i) || [])[1] || '').trim();
  const total = num((html.match(/class="totalNumb txtMax"[^>]*>([\s\S]*?)<\/span>/i) || [])[1])
    || num((t.match(/Valor a pagar R\$:?\s*([\d.,]+)/i) || t.match(/Valor Total da Nota\s*:?\s*([\d.,]+)/i) || t.match(/Valor total R\$:?\s*([\d.,]+)/i) || [])[1]);
  const data = ((t.match(/Emiss[ãa]o:?\s*(\d{2}\/\d{2}\/\d{4}(?:\s+\d{2}:\d{2}(?::\d{2})?)?)/i) || t.match(/(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})/) || [])[1] || '').trim();
  return { loja: loja.slice(0, 80), total, data };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const qs = new URL(req.url || '/', 'http://x').searchParams;
  // u = conteúdo inteiro do QR Code; ou chave = só o parâmetro p de uma nota de SC
  const chave = qs.get('chave');
  req.query = { ...(req.query || {}), u: qs.get('u') || qs.get('url') || (req.query && req.query.u) || (chave ? 'https://sat.sef.sc.gov.br/nfce/consulta?p=' + chave : ''), teste: qs.get('teste') || (req.query && req.query.teste) };
  // ?teste=1 responde sempre 200, pra conferir o diagnóstico pelo navegador
  if (req.query && req.query.teste) { const st = res.status.bind(res); res.status = () => st(200); }
  let bruto = String((req.query && (req.query.u || req.query.url)) || '').trim();
  if (/^https?%3A/i.test(bruto)) { try { bruto = decodeURIComponent(bruto); } catch (e) { /* segue */ } }
  let alvo;
  try {
    alvo = new URL(bruto.startsWith('http') ? bruto : 'https://' + bruto);
  } catch (e) {
    return res.status(400).json({ erro: 'Não reconheci o código. Aponte a câmera pro QR Code do cupom.', ...(req.query.teste ? { recebido: String(req.url).slice(0, 300) } : {}) });
  }
  if (!HOSTS.includes(alvo.hostname.toLowerCase())) {
    return res.status(400).json({ erro: 'Esse QR Code não é de uma nota fiscal que o ComprasTech já lê (por enquanto: Santa Catarina).', host: alvo.hostname });
  }
  alvo.protocol = 'https:';
  try {
    const r = await fetch(alvo.toString(), {
      redirect: 'follow',
      signal: AbortSignal.timeout(14000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-BR,pt;q=0.9',
      },
    });
    const html = await r.text();
    const t = texto(html);
    let itens = portalPadrao(html), fonte = 'portal';
    if (!itens.length) { itens = porTexto(t); fonte = 'texto'; }
    if (!itens.length) { itens = porTabela(html); fonte = 'tabela'; }
    const cab = cabecalho(html, t);
    if (!itens.length) {
      return res.status(422).json({
        erro: /captcha/i.test(html) ? 'A Fazenda pediu verificação (captcha). Tente de novo em instantes.' : 'Não consegui ler os itens dessa nota.',
        diagnostico: { status: r.status, final: r.url, tamanho: html.length, titulo: limpa((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || ''),
          classes: [...new Set((html.match(/class="([^"]{2,30})"/g) || []).map((x) => x.slice(7, -1)))].slice(0, 60), amostra: t.slice(0, 1500) },
      });
    }
    res.status(200).json({ ...cab, itens, fonte, total_itens: Math.round(itens.reduce((s, i) => s + i.valor, 0) * 100) / 100 });
  } catch (e) {
    res.status(502).json({ erro: 'A consulta da Fazenda não respondeu. Tente de novo em instantes.', detalhe: String((e && e.message) || e) });
  }
};
