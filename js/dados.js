// =====================================================================
// Camada de dados
// O resto do site só conversa com o objeto que criarDados() devolve.
// Existem duas versões com as mesmas funções:
//   - nuvem(): usa o Supabase (login, banco, fotos e tempo real)
//   - demo():  guarda tudo no navegador, para testar sem servidor
// =====================================================================

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const configurado =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(SUPABASE_URL) &&
  typeof SUPABASE_ANON_KEY === 'string' && SUPABASE_ANON_KEY.length > 40;

export async function criarDados() {
  return configurado ? await nuvem() : demo();
}

// Mensagens do Supabase em português
function traduz(msg = '') {
  const m = String(msg);
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Toque em Entrar.';
  if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail primeiro (veja a caixa de entrada).';
  if (/Password should be at least/i.test(m)) return 'A senha precisa de pelo menos 6 caracteres.';
  if (/rate limit/i.test(m)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sem internet no momento.';
  if (/Código não encontrado/i.test(m)) return 'Código não encontrado. Confira as letras.';
  if (/should be different from the old/i.test(m)) return 'A senha nova precisa ser diferente da antiga.';
  if (/session.*missing|Auth session missing/i.test(m)) return 'O link expirou. Peça um novo em "Esqueci minha senha".';
  return m || 'Algo deu errado.';
}

// ---------------------------------------------------------------------
// SUPABASE
// ---------------------------------------------------------------------
async function nuvem() {
  // Chegou pelo link de "Esqueci minha senha"? (precisa olhar antes do Supabase limpar o endereço)
  const veioDoLinkDeSenha = /type=recovery/.test(location.hash + location.search);
  const { createClient } = await import(SUPABASE_JS);
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  let user = null, avisoSenha = null, pedidoSenha = veioDoLinkDeSenha;

  const ok = (r) => { if (r.error) throw new Error(traduz(r.error.message)); return r.data; };
  const perfil = () => user && {
    id: user.id,
    email: user.email,
    nome: (user.user_metadata && user.user_metadata.nome) || String(user.email || '').split('@')[0],
  };

  return {
    modo: 'nuvem',

    async sessao() {
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      return perfil();
    },
    aoMudarSessao(cb) {
      // O Supabase pede para não chamar outras funções dele dentro deste aviso,
      // por isso o setTimeout.
      sb.auth.onAuthStateChange((evento, s) => {
        user = s ? s.user : null;
        if (evento === 'PASSWORD_RECOVERY') pedidoSenha = true;
        setTimeout(() => {
          cb(perfil());
          if (pedidoSenha && user && avisoSenha) { pedidoSenha = false; avisoSenha(); }
        }, 0);
      });
    },
    // Chamado quando a pessoa volta pelo link do e-mail e precisa criar a senha nova.
    aoPedirNovaSenha(cb) {
      avisoSenha = cb;
      if (pedidoSenha && user) { pedidoSenha = false; setTimeout(cb, 0); }
    },
    async esqueciSenha(email) {
      ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
    },
    async novaSenha(senha) { ok(await sb.auth.updateUser({ password: senha })); },
    async entrar(email, senha) { ok(await sb.auth.signInWithPassword({ email, password: senha })); },
    async cadastrar(email, senha, nome) {
      const d = ok(await sb.auth.signUp({
        email, password: senha,
        options: { data: { nome }, emailRedirectTo: location.origin + location.pathname },
      }));
      return !d.session; // true = precisa confirmar o e-mail
    },
    async sair() { await sb.auth.signOut(); },

    // Só as listas das quais a pessoa participa (o administrador enxerga todas,
    // mas aqui mostramos só as dele).
    async listas() {
      const d = ok(await sb.from('listas').select('id,nome,codigo,dono,criado_em,icone,pag_tipo,pag_nome,limite,forma_id,membros!inner(user_id)').eq('membros.user_id', user.id).order('criado_em'));
      return d.map(({ membros, ...l }) => l);
    },
    async garantirListaInicial() { ok(await sb.rpc('garantir_lista_inicial')); },
    async listaPorId(id) { return ok(await sb.from('listas').select('id,nome,codigo,dono,criado_em,icone,pag_tipo,pag_nome,limite,forma_id').eq('id', id).single()); },
    async criarLista(nome) { return ok(await sb.from('listas').insert({ nome }).select().single()); },
    async editarLista(id, campos) { ok(await sb.from('listas').update(campos).eq('id', id)); },
    async apagarLista(id) { ok(await sb.from('listas').delete().eq('id', id)); },
    async entrarComCodigo(codigo) { return ok(await sb.rpc('entrar_na_lista', { p_codigo: codigo })); },
    async sairDaLista(id) { ok(await sb.from('membros').delete().eq('lista_id', id).eq('user_id', user.id)); },
    async membros(id) { return ok(await sb.from('membros').select('user_id,nome,papel').eq('lista_id', id).order('entrou_em')); },

    async itens(id) { return ok(await sb.from('itens').select('*').eq('lista_id', id)); },
    async criarItem(o) { return ok(await sb.from('itens').insert(o).select().single()); },
    async alterarItem(id, p) { return ok(await sb.from('itens').update(p).eq('id', id).select().single()); },
    async apagarItem(id) { ok(await sb.from('itens').delete().eq('id', id)); },
    async apagarItens(ids) { if (ids.length) ok(await sb.from('itens').delete().in('id', ids)); },

    // Tempo real: avisa quando alguém mexe nos itens desta lista.
    ouvirItens(id, cb) {
      const canal = sb.channel('itens-' + id)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'itens', filter: 'lista_id=eq.' + id }, (p) => cb('up', p.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'itens', filter: 'lista_id=eq.' + id }, (p) => cb('up', p.new))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'itens' }, (p) => cb('del', p.old))
        .subscribe();
      return () => { sb.removeChannel(canal); };
    },

    async frequentes() { return ok(await sb.from('frequentes').select('*').order('nome')); },
    async salvarFrequente(o) { return ok(await sb.from('frequentes').upsert(o).select().single()); },
    async apagarFrequente(id) { ok(await sb.from('frequentes').delete().eq('id', id)); },

    async salvarCompra(o) { return ok(await sb.from('compras').insert(o).select().single()); },

    // Pagamento e limite
    async formas() { return ok(await sb.from('formas').select('*').order('criado_em')); },
    async salvarForma(o) { return ok(await sb.from('formas').upsert(o).select().single()); },
    async apagarForma(id) { ok(await sb.from('formas').delete().eq('id', id)); },
    async definirPagamento(listaId, p) {
      ok(await sb.rpc('definir_pagamento', { p_lista: listaId, p_tipo: p.pag_tipo, p_nome: p.pag_nome, p_limite: p.limite, p_forma: p.forma_id }));
    },
    async usoDoMes() {
      const d = ok(await sb.rpc('uso_do_mes'));
      return Object.fromEntries((d || []).map((x) => [x.forma_id, Number(x.gasto) || 0]));
    },
    async compras() { return ok(await sb.from('compras').select('*').order('feita_em', { ascending: false }).limit(300)); },
    async apagarCompra(id) { ok(await sb.from('compras').delete().eq('id', id)); },

    // Administração (as funções no banco conferem se a pessoa é administradora)
    async souAdmin() { const r = await sb.rpc('e_admin'); return !r.error && r.data === true; },
    async adminNumeros() { return ok(await sb.rpc('admin_numeros')); },
    async adminUsuarios() { return ok(await sb.rpc('admin_usuarios')); },
    async adminListas() { return ok(await sb.rpc('admin_listas')); },
    async adminBloquear(id, bloquear) { ok(await sb.rpc('admin_bloquear', { p_user: id, p_bloquear: bloquear })); },
    async adminApagar(id) { ok(await sb.rpc('admin_apagar', { p_user: id })); },

    async cupomStatus() { return ok(await sb.rpc('cupom_status')); },
    async cupomConfig() { return ok(await sb.from('cupom_config').select('*').eq('id', 1).single()); },
    async salvarCupomConfig(c) { ok(await sb.from('cupom_config').update(c).eq('id', 1)); },
    // Lê a foto de um cupom fiscal (a IA roda no servidor, em /api/cupom)
    async lerCupom(dataUrl) {
      const { data } = await sb.auth.getSession();
      const token = data.session && data.session.access_token;
      if (!token) throw new Error('Entre na sua conta pra ler cupons.');
      let r;
      try {
        r = await fetch('/api/cupom', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ imagem: dataUrl }) });
      } catch (e) { throw new Error('Sem internet no momento.'); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.erro || 'Não deu pra ler o cupom agora.');
      return d;
    },

    async enviarFoto(blob) {
      const caminho = user.id + '/' + crypto.randomUUID() + '.jpg';
      ok(await sb.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg', upsert: false }));
      return sb.storage.from('fotos').getPublicUrl(caminho).data.publicUrl;
    },
  };
}

// ---------------------------------------------------------------------
// DEMONSTRAÇÃO (tudo no navegador)
// ---------------------------------------------------------------------
function demo() {
  const K = 'compras_demo_v1';
  let D = null;
  try { D = JSON.parse(localStorage.getItem(K)); } catch (e) { D = null; }
  D = Object.assign({ user: null, listas: [], itens: [], frequentes: [], compras: [] }, D || {});

  // Se o navegador não deixar guardar (modo privado, por exemplo),
  // a demonstração funciona só enquanto a página estiver aberta.
  let podeGuardar = true;
  try { localStorage.setItem(K + '_t', '1'); localStorage.removeItem(K + '_t'); } catch (e) { podeGuardar = false; }
  const grava = () => {
    if (!podeGuardar) return;
    try { localStorage.setItem(K, JSON.stringify(D)); }
    catch (e) { throw new Error('Sem espaço neste aparelho. Apague fotos ou itens antigos.'); }
  };
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const agora = () => new Date().toISOString();
  const copia = (o) => JSON.parse(JSON.stringify(o));
  let aviso = null;
  const avisa = () => setTimeout(() => aviso && aviso(D.user), 0);
  const apagarLista = async (id) => {
    D.listas = D.listas.filter((x) => x.id !== id);
    D.itens = D.itens.filter((x) => x.lista_id !== id);
    grava();
  };

  return {
    modo: 'demo',

    async sessao() { return D.user; },
    aoMudarSessao(cb) { aviso = cb; },
    aoPedirNovaSenha() {},
    async esqueciSenha() { throw new Error('No modo demonstração não há e-mail. Use qualquer senha pra entrar.'); },
    async novaSenha() {},
    async entrar(email) {
      if (!D.user || D.user.email !== email) D.user = { id: 'demo', email, nome: email.split('@')[0] };
      grava(); avisa();
    },
    async cadastrar(email, _senha, nome) {
      D.user = { id: 'demo', email, nome: nome || email.split('@')[0] };
      grava(); avisa();
      return false;
    },
    async sair() { D.user = null; grava(); avisa(); },

    async listas() { return copia(D.listas); },
    async garantirListaInicial() {
      if (!D.listas.length) { D.listas.push({ id: novoId(), nome: 'Mercado', codigo: 'DEMO', dono: 'demo', criado_em: agora() }); grava(); }
    },
    async listaPorId(id) { const l = D.listas.find((x) => x.id === id); if (!l) throw new Error('Lista não encontrada.'); return copia(l); },
    async souAdmin() { return false; },
    async criarLista(nome) {
      const l = { id: novoId(), nome, codigo: 'DEMO', dono: 'demo', criado_em: agora() };
      D.listas.push(l); grava(); return copia(l);
    },
    async editarLista(id, campos) { const l = D.listas.find((x) => x.id === id); if (l) Object.assign(l, campos); grava(); },
    apagarLista,
    async entrarComCodigo() { throw new Error('Compartilhar funciona quando o site estiver ligado ao Supabase.'); },
    sairDaLista: apagarLista,
    async membros() { return [{ user_id: 'demo', nome: D.user ? D.user.nome : 'Você', papel: 'dono' }]; },

    async itens(id) { return copia(D.itens.filter((x) => x.lista_id === id)); },
    async criarItem(o) {
      const r = {
        marca: '', categoria: 'Outros', qtd: 1, preco: 0, foto_url: '', pego: false, pego_em: null,
        pego_por_nome: '', frequente_id: null, ordem: 0, criado_em: agora(), ...o, id: o.id || novoId(),
      };
      D.itens.push(r); grava(); return copia(r);
    },
    async alterarItem(id, p) {
      const r = D.itens.find((x) => x.id === id);
      if (!r) throw new Error('Item não encontrado.');
      Object.assign(r, p); grava(); return copia(r);
    },
    async apagarItem(id) { D.itens = D.itens.filter((x) => x.id !== id); grava(); },
    async apagarItens(ids) { D.itens = D.itens.filter((x) => !ids.includes(x.id)); grava(); },
    ouvirItens() { return () => {}; },

    async frequentes() { return copia(D.frequentes); },
    async salvarFrequente(o) {
      let r = o.id && D.frequentes.find((x) => x.id === o.id);
      if (r) Object.assign(r, o);
      else { r = { user_id: 'demo', criado_em: agora(), ...o, id: o.id || novoId() }; D.frequentes.push(r); }
      grava(); return copia(r);
    },
    async apagarFrequente(id) { D.frequentes = D.frequentes.filter((x) => x.id !== id); grava(); },

    async formas() { return copia(D.formas || []); },
    async salvarForma(o) {
      D.formas = D.formas || [];
      let r = o.id && D.formas.find((x) => x.id === o.id);
      if (r) Object.assign(r, o); else { r = { user_id: 'demo', criado_em: agora(), ...o, id: o.id || novoId() }; D.formas.push(r); }
      grava(); return copia(r);
    },
    async apagarForma(id) { D.formas = (D.formas || []).filter((x) => x.id !== id); grava(); },
    async definirPagamento(listaId, p) { const l = D.listas.find((x) => x.id === listaId); if (l) Object.assign(l, p); grava(); },
    async usoDoMes() {
      const m = new Date(), u = {};
      D.compras.forEach((c) => { const d = new Date(c.feita_em); if (c.forma_id && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear()) u[c.forma_id] = (u[c.forma_id] || 0) + Number(c.total || 0); });
      return u;
    },
    async salvarCompra(o) {
      const r = { user_id: 'demo', feita_em: agora(), ...o, id: novoId() };
      D.compras.unshift(r); grava(); return copia(r);
    },
    async compras() { return copia(D.compras); },
    async apagarCompra(id) { D.compras = D.compras.filter((x) => x.id !== id); grava(); },

    async lerCupom() { throw new Error('A leitura de cupom funciona no site oficial, com a sua conta.'); },
    async cupomStatus() { return null; },

    async enviarFoto(blob) {
      return await new Promise((ok, falha) => {
        const f = new FileReader();
        f.onload = () => ok(String(f.result));
        f.onerror = () => falha(new Error('Não deu pra ler a foto.'));
        f.readAsDataURL(blob);
      });
    },
  };
}
