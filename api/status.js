// =====================================================================
// /api/status: diz se o ComprasTech está no ar.
// Um serviço de monitoramento (ex.: Better Stack) acessa este endereço
// a cada poucos minutos. Se o site ou o banco de dados cair, ele avisa.
// Como cada verificação consulta o banco, isso também evita que o
// Supabase grátis pause o projeto por falta de uso.
// =====================================================================

// Os mesmos valores públicos do js/config.js (a chave anon pode ficar à vista).
const SUPABASE_URL = 'https://wkgnktarmdazanmufuuw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndrZ25rdGFybWRhemFubXVmdXV3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NDI0NDAsImV4cCI6MjExMjIxODQ0MH0.Hn4yQqcCivHgOGt21UaEHYO0PcG5ji19zfzo645AZP0';

module.exports = async (req, res) => {
  const inicio = Date.now();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/saude', {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error('o banco respondeu com erro ' + r.status);
    const d = await r.json();
    if (!d || d.ok !== true) throw new Error('resposta inesperada do banco');
    res.status(200).json({ status: 'online', site: 'ok', banco: 'ok', tempo_ms: Date.now() - inicio, verificado_em: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ status: 'fora do ar', site: 'ok', banco: 'erro', detalhe: String((e && e.message) || e), verificado_em: new Date().toISOString() });
  }
};
