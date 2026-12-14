// =====================================================================
// Compras — o aplicativo
// Organização do arquivo:
//   1. Utilidades (formatar dinheiro, escapar texto, categorias)
//   2. Estado (o que está na tela)
//   3. Desenho das telas (render)
//   4. Ações (adicionar, marcar, apagar, fotos, listas, histórico)
//   5. Eventos (cliques, deslizar, arrastar)
//   6. Início (login e carregamento)
// =====================================================================

import { criarDados } from './dados.js';

// ---------- 1. Utilidades ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmt = (v) => BRL.format(Number(v) || 0);
const fmtCurto = (v) => (v >= 1000 ? 'R$ ' + (v / 1000).toFixed(1).replace('.', ',') + ' mil' : 'R$ ' + Math.round(v));
const num = (s) => {
  s = String(s || '').replace(/[^\d,.]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = parseFloat(s);
  return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;
};
const ed = (v) => (Number(v) ? Number(v).toFixed(2).replace('.', ',') : '');
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const qtdOk = (v) => Math.max(1, Math.min(999, parseInt(v, 10) || 1));
const fotoSrc = (u) => (typeof u === 'string' && (/^https:\/\//.test(u) || /^data:image\//.test(u)) ? u : '');
const thumb = (x, c) => {
  const s = fotoSrc(x.foto_url);
  return s
    ? `<img class="${c}" src="${esc(s)}" alt="" loading="lazy">`
    : `<span class="${c} emo" aria-hidden="true">${icone(x)}</span>`;
};

const ICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const IGRIP = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
const IPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';

// Corredores do mercado e palavras que ajudam a adivinhar cada um.
const CATS = ['Hortifrúti', 'Açougue', 'Padaria', 'Frios e laticínios', 'Mercearia', 'Bebidas', 'Biscoitos e doces', 'Congelados', 'Limpeza', 'Higiene', 'Bebê', 'Outros'];
const PALAVRAS = {
  'Hortifrúti': 'banana,maçã,laranja,limão,limões,tomate,cebola,cebola roxa,alho,batata,cenoura,alface,cheiro verde,coentro,salsa,cebolinha,melancia,mamão,abacaxi,uva,pepino,pimentão,repolho,couve,fruta,verdura,legume,manga,morango,abóbora,mandioca,aipim,beterraba,ovo,ovos',
  'Açougue': 'carne,carne moída,frango,peixe,linguiça,bife,costela,patinho,alcatra,picanha,coxa,sobrecoxa,peito de frango,bacon,filé',
  'Padaria': 'pão,pães,bisnaguinha,bolo,torrada,pão de forma',
  'Frios e laticínios': 'leite,leitinho,leite integral,queijo,presunto,requeijão,iogurte,manteiga,margarina,creme de leite,nata,mussarela,muçarela,peito de peru,salame,danone',
  'Mercearia': 'arroz,feijão,farinha,açúcar,sal,óleo,óleo de cozinha,azeite,macarrão,café,molho,milho,ervilha,leite condensado,massa para tapioca,tapioca,fubá,aveia,pipoca,tempero,vinagre,extrato de tomate,atum,sardinha,maionese,ketchup',
  'Bebidas': 'suco,refrigerante,água,cerveja,vinho,chá,energético,suco de uva',
  'Biscoitos e doces': 'biscoito,bolacha,passatempo,chocolate,bala,salgadinho,fandangos,chips,doce,nescau,nescauzinho,achocolatado,gelatina,sorvete,pirulito',
  'Congelados': 'congelado,lasanha,pizza,nuggets,batata palito,batata frita,hambúrguer,polpa',
  'Limpeza': 'detergente,sabão,sabão em pó,amaciante,desinfetante,água sanitária,cloro,esponja,papel toalha,saco de lixo,limpador,multiuso,lustra móveis',
  'Higiene': 'sabonete,shampoo,xampu,condicionador,pasta de dente,creme dental,escova de dente,desodorante,papel higiênico,absorvente,fio dental,cotonete',
  'Bebê': 'fralda,fraldas,lenço umedecido,pomada,mamadeira,papinha',
};
const REGRAS = Object.entries(PALAVRAS)
  .flatMap(([c, s]) => s.split(',').map((p) => [c, norm(p)]))
  .filter((r) => r[1])
  .sort((a, b) => b[1].length - a[1].length);
const adivinha = (nome) => {
  const n = ' ' + norm(nome).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const r = REGRAS.find(([, p]) => n.includes(' ' + p + ' ') || n.includes(' ' + p + 's '));
  return r ? r[0] : 'Outros';
};
const catDe = (x) => (CATS.includes(x.categoria) ? x.categoria : 'Outros');
// Ícone de cada produto: procura pelo nome; se não achar, usa o do corredor.
const ICONES = {
  '🥛': 'leite,leite integral,leite desnatado,leitinho,leite em po',
  '🥫': 'leite condensado,creme de leite,extrato de tomate,molho de tomate,ervilha,seleta,lata,enlatado',
  '🧀': 'queijo,mussarela,muçarela,requeijão,parmesão,cream cheese,ricota',
  '🥓': 'presunto,bacon,salame,peito de peru,mortadela,frios',
  '🧈': 'manteiga,margarina',
  '🥚': 'ovo,ovos',
  '🥣': 'iogurte,danone,granola,cereal,sucrilhos,aveia',
  '🍞': 'pão,pães,pão de forma,bisnaguinha,torrada,pão francês',
  '🎂': 'bolo',
  '🥩': 'carne,carne moída,bife,picanha,alcatra,patinho,costela,filé,acém,maminha,fraldinha',
  '🍗': 'frango,coxa,sobrecoxa,peito de frango,asa,coxinha da asa',
  '🐟': 'peixe,atum,sardinha,tilápia,salmão,bacalhau,camarão',
  '🌭': 'linguiça,salsicha,calabresa',
  '🍌': 'banana', '🍎': 'maçã', '🍊': 'laranja,tangerina,mexerica', '🍋': 'limão,limões',
  '🍅': 'tomate', '🧅': 'cebola,cebola roxa', '🧄': 'alho', '🥔': 'batata,batata doce,mandioca,aipim',
  '🥕': 'cenoura,beterraba', '🥬': 'alface,couve,repolho,rúcula,agrião,espinafre,verdura',
  '🌿': 'cheiro verde,coentro,salsa,salsinha,cebolinha,hortelã,manjericão',
  '🍉': 'melancia', '🍈': 'melão', '🥭': 'manga', '🍍': 'abacaxi', '🍇': 'uva', '🥒': 'pepino,abobrinha',
  '🫑': 'pimentão', '🍓': 'morango', '🎃': 'abóbora', '🥑': 'abacate', '🍐': 'pera', '🥝': 'kiwi',
  '🍑': 'pêssego', '🥥': 'coco', '🌽': 'milho,milho verde', '🍄': 'cogumelo,champignon', '🍎 ': 'fruta',
  '🍚': 'arroz', '🫘': 'feijão,lentilha,grão de bico', '🌾': 'farinha,farinha de trigo,fubá,trigo,farofa,massa para tapioca,tapioca,polvilho',
  '🧂': 'sal,tempero,caldo,sazon,orégano,pimenta,colorau', '🍬': 'açúcar,bala,doce,pirulito,adoçante',
  '🫗': 'óleo,óleo de cozinha,óleo de soja', '🫒': 'azeite,azeitona', '🍯': 'mel,geleia', '🥜': 'amendoim,paçoca',
  '🥫 ': 'maionese,ketchup,mostarda,vinagre',
  '🍝': 'macarrão,massa,espaguete,miojo,lasanha,nhoque', '🍕': 'pizza', '🍔': 'hambúrguer,hamburguer',
  '🍟': 'batata palito,batata frita', '🍿': 'pipoca', '🍫': 'chocolate,nescau,nescauzinho,achocolatado,toddy,toddynho',
  '🍪': 'biscoito,bolacha,passatempo,cookie,wafer,rosquinha', '🥨': 'salgadinho,fandangos,chips,doritos,ruffles,cheetos',
  '🍮': 'gelatina,pudim', '🍨': 'sorvete,picolé', '🧊': 'gelo,congelado,polpa,nuggets',
  '☕': 'café,cafe', '🍵': 'chá', '🧃': 'suco,suco de uva,suco de caixa,suco de laranja', '🥤': 'refrigerante,coca,guaraná,refri',
  '💧': 'água,agua,água mineral', '🍺': 'cerveja', '🍷': 'vinho', '⚡': 'energético',
  '🧽': 'esponja,detergente,limpador,multiuso,lustra móveis,palha de aço,bombril', '🧺': 'sabão,sabão em pó,sabão líquido,amaciante',
  '🧴': 'desinfetante,água sanitária,cloro,álcool,shampoo,xampu,condicionador,hidratante,desodorante,protetor solar,creme',
  '🧻': 'papel higiênico,papel toalha,guardanapo,lenço de papel', '🗑️': 'saco de lixo',
  '🧼': 'sabonete,sabonete líquido', '🪥': 'escova de dente,pasta de dente,creme dental,fio dental,enxaguante',
  '🌸': 'absorvente', '🪒': 'barbeador,lâmina,gilete',
  '🍼': 'mamadeira,papinha,leite em pó infantil,fórmula', '👶': 'fralda,fraldas,lenço umedecido,pomada de assadura',
  '💊': 'remédio,dipirona,paracetamol,vitamina', '🐶': 'ração,petisco', '🐾': 'areia de gato,areia',
  '💡': 'lâmpada', '🔋': 'pilha,bateria', '🕯️': 'vela', '🔥': 'carvão,fósforo,isqueiro,gás',
};
const ICONE_CAT = {
  'Hortifrúti': '🥬', 'Açougue': '🥩', 'Padaria': '🥖', 'Frios e laticínios': '🧀', 'Mercearia': '🥫', 'Bebidas': '🥤',
  'Biscoitos e doces': '🍪', 'Congelados': '🧊', 'Limpeza': '🧽', 'Higiene': '🧼', 'Bebê': '🍼', 'Outros': '🛒',
};
const REGRAS_IC = Object.entries(ICONES)
  .flatMap(([e, s]) => s.split(',').map((p) => [e.trim(), norm(p)]))
  .filter((r) => r[1])
  .sort((a, b) => b[1].length - a[1].length);
const icone = (x) => {
  const n = ' ' + norm(x.nome).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const r = REGRAS_IC.find(([, p]) => n.includes(' ' + p + ' ') || n.includes(' ' + p + 's ') || n.includes(' ' + p + 'es '));
  return r ? r[0] : (ICONE_CAT[catDe(x)] || '🛒');
};



// Ícone de cada lista: o escolhido pela pessoa ou, se nenhum, pelo nome.
const ICONES_LISTA = [
  ['🛒', 'Mercado', 'mercado,supermercado,compras,compra do mes,mes,atacado,atacadao,rancho'],
  ['💊', 'Farmácia', 'farmacia,remedio,remedios,drogaria,saude'],
  ['🥖', 'Padaria', 'padaria,pao,paes,cafe da manha'],
  ['🥩', 'Açougue', 'acougue,carnes'],
  ['🍖', 'Churrasco', 'churrasco,churras,carvao'],
  ['🥬', 'Feira', 'feira,hortifruti,sacolao,verdurao,frutas,verduras'],
  ['🧽', 'Limpeza', 'limpeza,faxina'],
  ['🏠', 'Casa', 'casa,lar,utilidades,cozinha'],
  ['🍼', 'Bebê', 'bebe,nenem,enxoval,fraldas,filho,filha'],
  ['🐾', 'Pet', 'pet,petshop,cachorro,gato,racao'],
  ['🎉', 'Festa', 'festa,confraternizacao,reuniao'],
  ['🎂', 'Aniversário', 'aniversario,niver,bolo'],
  ['🎄', 'Natal', 'natal,ceia,reveillon,ano novo'],
  ['📚', 'Escola', 'escola,material escolar,faculdade,estudos'],
  ['🔨', 'Obra', 'obra,reforma,construcao,material de construcao,ferragem'],
  ['🍷', 'Bebidas', 'bebidas,adega,cerveja'],
  ['👕', 'Roupas', 'roupa,roupas,vestuario,calcados'],
  ['💄', 'Beleza', 'beleza,cosmeticos,maquiagem,perfumaria'],
  ['🎁', 'Presentes', 'presente,presentes,lembrancinhas'],
  ['🏖️', 'Viagem', 'viagem,praia,ferias,acampamento'],
  ['📝', 'Outros', ''],
];
const iconeLista = (l) => {
  if (!l) return '🛒';
  if (l.icone && ICONES_LISTA.some((x) => x[0] === l.icone)) return l.icone;
  const n = ' ' + norm(l.nome).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const r = ICONES_LISTA
    .flatMap(([e, , s]) => s.split(',').filter(Boolean).map((p) => [e, p]))
    .sort((a, b) => b[1].length - a[1].length)
    .find(([, p]) => n.includes(' ' + p + ' '));
  return r ? r[0] : '📝';
};

// ---------- 2. Estado ----------
const E = { user: null, listas: [], listaId: null, itens: [], membros: [], freq: [], compras: null, view: 'lista', fCat: 'Todas', unsub: null,
  formas: [], uso: {},
  admin: false, adm: null, admTab: 'usuarios' };
let dados = null, Sortable = null, sortables = [], arrastando = false, adiado = false, editando = null, alvoFoto = 'novo', tT = null, ultimoId;

const listaAtual = () => E.listas.find((l) => l.id === E.listaId);
const souDono = (l) => !!(l && E.user && l.dono === E.user.id);
const podeGerir = (l) => souDono(l) || !!(l && l.alheia && E.admin);
const linha = (x) => (Number(x.preco) || 0) * (x.qtd || 1);
const nItem = (r) => ({ ...r, preco: Number(r.preco) || 0, qtd: r.qtd || 1, ordem: Number(r.ordem) || 0 });
const nFreq = (r) => ({ ...r, preco: Number(r.preco) || 0, qtd_padrao: r.qtd_padrao || 1, marca: r.marca || '', categoria: r.categoria || 'Outros' });
const fq = (f) => ({ ...(f.id ? { id: f.id } : {}), nome: f.nome, marca: f.marca || '', categoria: f.categoria || 'Outros', preco: Number(f.preco) || 0, qtd_padrao: f.qtd_padrao || 1, foto_url: f.foto_url || '' });

function toast(msg, desfazer) {
  const t = $('toast');
  t.innerHTML = '<span></span>' + (desfazer ? '<button type="button">Desfazer</button>' : '');
  t.firstChild.textContent = msg;
  t.classList.remove('hide');
  if (desfazer) t.querySelector('button').onclick = () => { t.classList.add('hide'); desfazer(); };
  clearTimeout(tT);
  tT = setTimeout(() => t.classList.add('hide'), desfazer ? 6000 : 2600);
}
async function tenta(fn) {
  try { return await fn(); }
  catch (e) { console.error(e); toast(e.message || 'Algo deu errado.'); return null; }
}

// ---------- 3. Desenho das telas ----------
function render() {
  renderTopo();
  for (const v of ['lista', 'frequentes', 'historico', 'admin']) $('p_' + v).classList.toggle('hide', E.view !== v);
  const ae = document.activeElement;
  if (E.view === 'lista' && (arrastando || (ae && ae.classList && ae.classList.contains('pr')))) { adiado = true; return; }
  adiado = false;
  if (E.view === 'lista') renderLista();
  else if (E.view === 'frequentes') renderFreq();
  else if (E.view === 'admin') renderAdmin();
  else renderHist();
}

function renderTopo() {
  const l = listaAtual();
  $('lNome').innerHTML = l
    ? `<span class="lic" aria-hidden="true">${iconeLista(l)}</span>${esc(l.alheia ? l.nome + ' · admin' : l.nome)}`
    : 'Minhas listas';
  $('navAdmin').classList.toggle('hide', !E.admin);
  const it = E.itens, done = it.filter((x) => x.pego);
  const tot = done.reduce((s, x) => s + linha(x), 0), prev = it.reduce((s, x) => s + linha(x), 0);
  const semp = it.filter((x) => !x.preco).length;
  $('tot').textContent = fmt(tot);
  $('prev').textContent = fmt(prev);
  $('prog').textContent = `${done.length} de ${it.length} ${it.length === 1 ? 'item pego' : 'itens pegos'}`;
  $('semp').textContent = semp && it.length ? ` · ${semp} sem preço` : '';
  $('pbar').style.width = (it.length ? (done.length / it.length) * 100 : 0) + '%';
  renderPagamento(tot, prev);
  $('bShare').classList.toggle('on', E.membros.length > 1);
  const lv = E.view === 'lista';
  $('hLista').classList.toggle('hide', !lv);
  $('hOutro').classList.toggle('hide', lv);
  $('ctl').classList.toggle('hide', E.view === 'historico' || E.view === 'admin');
  $('aN').placeholder = E.view === 'frequentes' ? 'Novo frequente…' : 'Adicionar item…';
  if (!lv) {
    const T = {
      frequentes: ['Frequentes', `Um toque coloca na lista "${l ? l.nome : ''}"`],
      historico: ['Histórico', 'Quanto você gastou em cada compra'],
      admin: ['Administração', 'Usuários, listas e números do site'],
    }[E.view];
    $('hTit').textContent = T[0];
    $('hSub').textContent = T[1];
  }
  document.querySelectorAll('.bnav button').forEach((b) => b.setAttribute('aria-current', b.dataset.v === E.view ? 'page' : 'false'));
}

function linhaItem(x) {
  const q = x.qtd || 1, p = x.preco || 0;
  const sub = [
    x.marca,
    p && q > 1 ? `${q} × ${fmt(p)} = ${fmt(p * q)}` : '',
    x.pego && x.pego_por_nome && E.membros.length > 1 ? 'pego por ' + x.pego_por_nome : '',
  ].filter(Boolean).join(' · ');
  return `<div class="it${x.pego ? ' done' : ''}" data-id="${esc(x.id)}">
    <div class="bg" aria-hidden="true"><span class="bgR">${x.pego ? 'Voltar' : 'Peguei'}</span><span class="bgL">Apagar</span></div>
    <div class="fr">
      ${x.pego ? '<span></span>' : `<span class="hd" aria-hidden="true">${IGRIP}</span>`}
      <button class="ck" data-a="ck" aria-label="${x.pego ? 'Desmarcar' : 'Peguei'}: ${esc(x.nome)}"><span>${ICK}</span></button>
      ${thumb(x, 'th')}
      <button class="nm" data-a="ed"><b>${esc(x.nome)}${q > 1 ? ` <span class="n">(${q})</span>` : ''}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>
      <input class="pr" data-a="pr" inputmode="decimal" enterkeyhint="done" placeholder="R$" value="${esc(ed(p))}" aria-label="Preço de ${esc(x.nome)}">
    </div></div>`;
}

function renderLista() {
  sortables.forEach((s) => s.destroy());
  sortables = [];
  const el = $('list'), it = E.itens;
  if (!E.listaId) { el.innerHTML = '<p class="empty">Crie uma lista tocando no nome lá em cima.</p>'; return; }
  if (!it.length) { el.innerHTML = '<p class="empty">Lista vazia. Escreva um item acima, tire uma foto ou toque num frequente.</p>'; return; }
  const pend = it.filter((x) => !x.pego);
  const done = it.filter((x) => x.pego).sort((a, b) => String(b.pego_em || '').localeCompare(String(a.pego_em || '')));
  const ordem = (a, b) => (a.ordem - b.ordem) || String(a.criado_em || '').localeCompare(String(b.criado_em || ''));
  const grupos = CATS.map((c) => [c, pend.filter((x) => catDe(x) === c).sort(ordem)]).filter((g) => g[1].length);
  const tot = done.reduce((s, x) => s + linha(x), 0);
  let h = pend.length
    ? `<div class="sec"><span>Falta pegar (${pend.length})</span></div>` +
      grupos.map(([c, xs]) => `<div class="cat"><span class="ce" aria-hidden="true">${ICONE_CAT[c] || ''}</span>${esc(c)}</div><div class="grp" data-cat="${esc(c)}">${xs.map(linhaItem).join('')}</div>`).join('')
    : '<p class="empty">Tudo pego! Toque em Finalizar compra para guardar no histórico.</p>';
  if (done.length) h += `<div class="sec"><span>No carrinho (${done.length})</span><span class="n">${fmt(tot)}</span></div><div>${done.map(linhaItem).join('')}</div>`;
  el.innerHTML = h;
  if (Sortable) {
    el.querySelectorAll('.grp').forEach((g) => sortables.push(Sortable.create(g, {
      handle: '.hd', animation: 150,
      onStart: () => { arrastando = true; },
      onEnd: (ev) => { arrastando = false; salvaOrdem(ev.to); },
    })));
  }
}

function renderFreq() {
  const q = norm($('fS').value);
  const cats = ['Todas', ...CATS.filter((c) => E.freq.some((f) => catDe(f) === c))];
  if (!cats.includes(E.fCat)) E.fCat = 'Todas';
  $('fCats').innerHTML = cats.map((c) => `<button class="chip${c === E.fCat ? ' on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  const naLista = new Set();
  E.itens.filter((x) => !x.pego).forEach((x) => { if (x.frequente_id) naLista.add(x.frequente_id); naLista.add(norm(x.nome)); });
  const fs = E.freq
    .filter((f) => (E.fCat === 'Todas' || catDe(f) === E.fCat) && (!q || norm(f.nome + ' ' + f.marca).includes(q)))
    .sort((a, b) => norm(a.nome).localeCompare(norm(b.nome)));
  $('freq').innerHTML = fs.length
    ? fs.map((f) => {
      const on = naLista.has(f.id) || naLista.has(norm(f.nome));
      return `<div class="fc${on ? ' in' : ''}" data-id="${esc(f.id)}">${thumb(f, 'ph')}
        <div class="bd"><b>${esc(f.nome)}</b><small>${esc([f.marca, f.preco ? fmt(f.preco) : ''].filter(Boolean).join(' · '))}</small></div>
        <div class="ft"><button class="ad" data-a="ad">${on ? 'Na lista · +1' : '+ Adicionar'}</button><button data-a="fe" aria-label="Editar ${esc(f.nome)}">${IPEN}</button></div></div>`;
    }).join('')
    : `<p class="empty" style="grid-column:1/-1">${q || E.fCat !== 'Todas' ? 'Nada encontrado.' : 'Nenhum frequente ainda. Escreva acima ou tire uma foto do produto.'}</p>`;
}

async function renderHist() {
  const el = $('hist');
  if (E.compras === null) {
    el.innerHTML = '<p class="empty">Carregando…</p>';
    const c = await tenta(() => dados.compras());
    E.compras = (c || []).map((x) => ({ ...x, total: Number(x.total) || 0 }));
    if (E.view === 'historico') renderHist();
    return;
  }
  if (!E.compras.length) {
    el.innerHTML = '<p class="empty">Nenhuma compra salva ainda. No fim do mercado, toque em Finalizar compra.</p>';
    return;
  }
  const hoje = new Date(), meses = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    meses.push({ k: d.getFullYear() + '-' + d.getMonth(), r: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), v: 0 });
  }
  E.compras.forEach((c) => {
    const d = new Date(c.feita_em), m = meses.find((x) => x.k === d.getFullYear() + '-' + d.getMonth());
    if (m) m.v += c.total;
  });
  const max = Math.max(...meses.map((m) => m.v), 1), cur = meses[5], ant = meses[4];
  const delta = ant.v ? Math.round(((cur.v - ant.v) / ant.v) * 100) : null;
  const media = E.compras.reduce((s, c) => s + c.total, 0) / E.compras.length;
  el.innerHTML = `
    <div class="kpi">
      <div><small>Este mês</small><b class="n">${fmt(cur.v)}</b><span>${delta === null ? 'sem compras no mês passado' : (delta > 0 ? '+' : '') + delta + '% que o mês passado'}</span></div>
      <div><small>Média por compra</small><b class="n">${fmt(media)}</b><span>${E.compras.length} ${E.compras.length === 1 ? 'compra salva' : 'compras salvas'}</span></div>
    </div>
    <div class="bars" role="img" aria-label="Gasto por mês nos últimos 6 meses">
      ${meses.map((m, i) => `<div class="bc${i === 5 ? ' cur' : ''}"><span class="bv n">${m.v ? esc(fmtCurto(m.v)) : ''}</span><div class="ba"><i style="height:${Math.max(1, (m.v / max) * 100).toFixed(1)}%"></i></div><span class="bl">${esc(m.r)}</span></div>`).join('')}
    </div>
    ${porForma()}
    <div class="sec"><span>Compras</span></div>
    ${E.compras.map((c) => `<details class="cp"><summary><span><b>${esc(c.lista_nome || 'Compra')}</b><small>${esc(new Date(c.feita_em).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }))} · ${esc(c.qtd_itens)} itens${c.pag_tipo ? ' · ' + esc(pagTexto(c.pag_tipo, c.pag_nome)) : ''}</small></span><b class="n">${fmt(c.total)}</b></summary>
      <ul>${(Array.isArray(c.itens) ? c.itens : []).map((i) => `<li><span>${esc(i.nome)}${i.qtd > 1 ? ' (' + esc(i.qtd) + ')' : ''}</span><span class="n">${Number(i.preco) ? fmt(Number(i.preco) * (i.qtd || 1)) : '—'}</span></li>`).join('')}</ul>
      <div class="pa" style="margin:0 0 12px"><button class="btn sm" data-dvc="${esc(c.id)}">Dividir esta compra</button>${c.user_id === E.user.id ? `<button class="btn dan sm" data-del="${esc(c.id)}">Apagar do histórico</button>` : ''}</div></details>`).join('')}`;
}

// Histórico: quanto saiu de cada forma de pagamento neste mês
function porForma() {
  const h = new Date(), grupos = {};
  E.compras.forEach((c) => {
    const d = new Date(c.feita_em);
    if (d.getMonth() !== h.getMonth() || d.getFullYear() !== h.getFullYear()) return;
    const k = c.forma_id || (c.pag_tipo + '|' + norm(c.pag_nome));
    const g = grupos[k] || (grupos[k] = { tipo: c.pag_tipo, nome: c.pag_nome, forma: c.forma_id, total: 0 });
    g.total += c.total;
  });
  const gs = Object.values(grupos).sort((a, b) => b.total - a.total);
  if (!gs.length || (gs.length === 1 && !gs[0].tipo)) return '';
  return `<div class="sec"><span>Este mês por forma de pagamento</span></div><div class="pfs">${gs.map((g) => {
    const f = g.forma && E.formas.find((x) => x.id === g.forma), lim = f && f.limite > 0 ? f.limite : 0;
    return `<div class="pf"><span>${esc(g.tipo ? pagTexto(g.tipo, g.nome) : 'Sem forma de pagamento')}</span><b class="n">${fmt(g.total)}${lim ? `<small> de ${fmt(lim)}</small>` : ''}</b>${lim ? `<span class="lbar ${nivelLimite(g.total, lim)}"><i style="width:${Math.min(100, (g.total / lim) * 100).toFixed(1)}%"></i></span>` : ''}</div>`;
  }).join('')}</div>`;
}

function renderSug() {
  const q = norm($('aN').value), el = $('sug');
  if (E.view !== 'lista' || q.length < 2) { el.innerHTML = ''; return; }
  const fs = E.freq.filter((f) => norm(f.nome + ' ' + f.marca).includes(q)).slice(0, 8);
  el.innerHTML = fs.map((f) => `<button type="button" class="chip" data-f="${esc(f.id)}"><span class="ce" aria-hidden="true">${icone(f)}</span>${esc(f.nome)}</button>`).join('');
}

// ---------- 4. Ações ----------
function poeItem(r) {
  const x = nItem(r);
  if (x.lista_id !== E.listaId) return;
  const i = E.itens.findIndex((y) => y.id === x.id);
  if (i < 0) E.itens.push(x); else E.itens[i] = x;
  render();
}

async function adicionar(d) {
  const l = listaAtual();
  if (!l) { toast('Crie uma lista primeiro.'); return; }
  const f = d.freq || E.freq.find((y) => norm(y.nome) === norm(d.nome));
  const ex = E.itens.find((y) => !y.pego && norm(y.nome) === norm(d.nome));
  if (ex) {
    const q = qtdOk((ex.qtd || 1) + (d.qtd || 1));
    await alterar(ex, { qtd: q });
    toast(`${ex.nome}: agora ${q}`);
    return;
  }
  const cat = d.categoria || (f && f.categoria !== 'Outros' ? f.categoria : adivinha(d.nome));
  const maxOrd = Math.max(-1, ...E.itens.filter((y) => catDe(y) === cat).map((y) => y.ordem || 0));
  const o = {
    lista_id: l.id, nome: d.nome, categoria: cat, qtd: qtdOk(d.qtd), ordem: maxOrd + 1,
    marca: d.marca ?? (f ? f.marca : ''),
    preco: d.preco ?? (f ? f.preco : 0),
    foto_url: d.foto_url || (f ? f.foto_url : '') || '',
    frequente_id: f ? f.id : null,
  };
  const r = await tenta(() => dados.criarItem(o));
  if (r) { poeItem(r); if (E.view !== 'lista') toast('Na lista: ' + r.nome); }
}

async function alterar(x, patch) {
  const antes = { ...x };
  Object.assign(x, patch);
  render();
  try { const r = await dados.alterarItem(x.id, patch); if (r) poeItem(r); }
  catch (e) { Object.assign(x, antes); render(); toast(e.message); }
}

function marcar(x) {
  const pegar = !x.pego;
  alterar(x, { pego: pegar, pego_em: pegar ? new Date().toISOString() : null, pego_por_nome: pegar ? E.user.nome : '' });
  if (pegar && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* sem vibração */ } }
}

async function apagar(x) {
  const copia = { ...x };
  E.itens = E.itens.filter((y) => y.id !== x.id);
  render();
  const ok = await tenta(() => dados.apagarItem(x.id));
  if (ok !== null) toast('Apagado: ' + copia.nome, async () => { const r = await tenta(() => dados.criarItem(copia)); if (r) poeItem(r); });
  else { E.itens.push(copia); render(); }
}

async function salvaOrdem(g) {
  const mud = [];
  [...g.querySelectorAll('.it')].forEach((r, i) => {
    const x = E.itens.find((y) => y.id === r.dataset.id);
    if (x && x.ordem !== i) { x.ordem = i; mud.push(x); }
  });
  if (adiado) render();
  if (mud.length) await tenta(() => Promise.all(mud.map((x) => dados.alterarItem(x.id, { ordem: x.ordem }))));
}

async function salvaFreq(o) {
  const r = await tenta(() => dados.salvarFrequente(fq(o)));
  if (!r) return null;
  const f = nFreq(r), i = E.freq.findIndex((y) => y.id === f.id);
  if (i < 0) E.freq.push(f); else E.freq[i] = f;
  render();
  return f;
}

// O preço digitado na lista vira o "último preço" do frequente.
function atualizaPrecoFreq(x, p) {
  const f = x.frequente_id && E.freq.find((y) => y.id === x.frequente_id);
  if (f && p && f.preco !== p) salvaFreq({ ...f, preco: p });
}

async function reduz(file, max) {
  try {
    const img = await createImageBitmap(file);
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob((b) => ok(b || file), 'image/jpeg', 0.82));
  } catch (e) { return file; }
}

async function anexaFoto(file) {
  if (!editando || !$('shMsg')) return;
  const r = editando.row, msg = $('shMsg'), okB = $('shOk');
  okB.disabled = true;
  msg.textContent = 'Enviando a foto…';
  try {
    const b = await reduz(file, dados.modo === 'demo' ? 320 : 900);
    const ph = $('shPh');
    ph.innerHTML = '<img class="th" alt="">';
    ph.firstChild.src = URL.createObjectURL(b);
    r.foto_url = await dados.enviarFoto(b);
    msg.textContent = 'Foto pronta.';
  } catch (e) {
    msg.textContent = 'Não deu pra enviar a foto. ' + (e.message || '');
  }
  okB.disabled = false;
}

// ----- painel de baixo -----
function painel(html) { $('toast').classList.add('hide'); $('pn').innerHTML = html; $('sh').classList.remove('hide'); }
function fecha() { $('sh').classList.add('hide'); editando = null; DV = null; CP = null; }

function abrirItem(x, { novo = false, tipo = 'item', deFoto = false } = {}) {
  editando = { tipo, novo, row: { ...x }, catManual: !novo };
  const r = editando.row, isI = tipo === 'item';
  const temFreq = !!(r.frequente_id && E.freq.some((f) => f.id === r.frequente_id));
  painel(`<h2 id="shT">${novo ? (isI ? 'Novo item' : 'Novo frequente') : (isI ? 'Editar item' : 'Editar frequente')}</h2>
    <div class="phb"><span id="shPh">${thumb(r, 'th')}</span><div>
      <div class="row"><button type="button" class="btn" id="shCam">${fotoSrc(r.foto_url) ? 'Trocar foto' : 'Pôr foto'}</button>${fotoSrc(r.foto_url) ? '<button type="button" class="btn" id="shRm">Tirar</button>' : ''}</div>
      <p class="note" id="shMsg"></p></div></div>
    <label class="fl">Produto<input id="eN" value="${esc(r.nome)}" placeholder="Ex.: Leite condensado" maxlength="80"></label>
    <label class="fl">Marca<input id="eM" value="${esc(r.marca)}" placeholder="Opcional" maxlength="40"></label>
    <label class="fl">Corredor<select id="eC">${CATS.map((c) => `<option${c === catDe(r) ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <div class="two">
      <div class="fl">Quantidade<div class="stp"><button type="button" class="btn" data-s="-1" aria-label="Menos">−</button><input id="eQ" type="number" inputmode="numeric" min="1" max="999" value="${esc(isI ? r.qtd || 1 : r.qtd_padrao || 1)}" aria-label="Quantidade"><button type="button" class="btn" data-s="1" aria-label="Mais">+</button></div></div>
      <label class="fl">Preço unitário<input id="eP" inputmode="decimal" placeholder="0,00" value="${esc(ed(r.preco))}"></label>
    </div>
    ${isI ? `<label class="chk"><input type="checkbox" id="eF"${temFreq || deFoto ? ' checked' : ''}> Guardar nos frequentes</label>` : ''}
    <div class="pa"><button type="button" class="btn" id="shX">Cancelar</button>${novo ? '' : '<button type="button" class="btn dan" id="shDel">Excluir</button>'}<button type="button" class="btn pri" id="shOk">Salvar</button></div>`);
  if (novo && !deFoto) setTimeout(() => { const n = $('eN'); if (n) n.focus(); }, 60);
}

async function salvarItemSheet() {
  const o = editando, r = o.row, n = $('eN').value.trim();
  if (!n) { $('eN').focus(); return; }
  const vals = { nome: n, marca: $('eM').value.trim(), categoria: $('eC').value, preco: num($('eP').value), foto_url: r.foto_url || '' };
  const q = qtdOk($('eQ').value);
  $('shOk').disabled = true;
  if (o.tipo === 'freq') {
    await salvaFreq({ ...(o.novo ? {} : { id: r.id }), ...vals, qtd_padrao: q });
    fecha();
    return;
  }
  let fid = r.frequente_id || null;
  if ($('eF').checked) {
    const f = fid && E.freq.find((y) => y.id === fid);
    const fr = await salvaFreq({ ...(f ? { id: f.id } : {}), ...vals, preco: vals.preco || (f ? f.preco : 0), qtd_padrao: f ? f.qtd_padrao : q });
    if (fr) fid = fr.id;
  }
  fecha();
  if (o.novo) await adicionar({ ...vals, qtd: q, freq: fid ? E.freq.find((y) => y.id === fid) : null });
  else {
    const x = E.itens.find((y) => y.id === r.id);
    if (x) await alterar(x, { ...vals, qtd: q, frequente_id: fid });
  }
}

function abrirListas() {
  const l = listaAtual(), dono = podeGerir(l);
  painel(`<h2 id="shT">Minhas listas</h2>
    <div class="ll">${E.listas.map((x) => `<button class="lrow${x.id === E.listaId ? ' on' : ''}" data-l="${esc(x.id)}"><b><span class="lic" aria-hidden="true">${iconeLista(x)}</span>${esc(x.nome)}</b><small>${x.alheia ? 'Aberta como admin' : souDono(x) ? 'Sua' : 'Compartilhada com você'}</small></button>`).join('')}</div>
    <form class="inl" id="fNova"><input id="nlN" placeholder="Nova lista (ex.: Farmácia)" maxlength="60" aria-label="Nome da nova lista"><button class="btn pri">Criar</button></form>
    <form class="inl" id="fCod"><input id="nlC" placeholder="Código de convite" maxlength="12" autocapitalize="characters" aria-label="Código de convite"><button class="btn">Entrar</button></form>
    ${l ? `<div class="sep"></div>
    ${dono ? `<h3>Ícone de "${esc(l.nome)}"</h3>
    <div class="icg" role="radiogroup" aria-label="Ícone da lista">
      <button type="button" class="icb${!l.icone ? ' on' : ''}" data-ic="" role="radio" aria-checked="${!l.icone}" title="Automático, pelo nome"><span>Auto</span></button>
      ${ICONES_LISTA.map(([e, nome]) => `<button type="button" class="icb${l.icone === e ? ' on' : ''}" data-ic="${e}" role="radio" aria-checked="${l.icone === e}" aria-label="${esc(nome)}" title="${esc(nome)}">${e}</button>`).join('')}
    </div>` : ''}
    <form class="inl" id="fRen"><input id="nlR" value="${esc(l.nome)}" maxlength="60" aria-label="Nome da lista atual"${dono ? '' : ' disabled'}><button class="btn"${dono ? '' : ' disabled'}>Renomear</button></form>
    <div class="pa"><button type="button" class="btn" id="shX">Fechar</button><button type="button" class="btn dan" id="lDel">${dono ? 'Apagar esta lista' : 'Sair desta lista'}</button></div>`
    : '<div class="pa"><button type="button" class="btn" id="shX">Fechar</button></div>'}`);
}

async function abrirShare() {
  const l = listaAtual();
  if (!l) return;
  if (dados.modo === 'demo') {
    painel(`<h2 id="shT">Compartilhar</h2><p class="note">Quando o site estiver ligado ao Supabase, aqui aparece um código. Quem entrar com ele vê e marca os mesmos itens, ao vivo.</p><div class="pa"><button type="button" class="btn pri" id="shX">Entendi</button></div>`);
    return;
  }
  const ms = await tenta(() => dados.membros(l.id));
  if (ms) E.membros = ms;
  renderTopo();
  painel(`<h2 id="shT">Compartilhar "${esc(l.nome)}"</h2>
    <p class="note">Quem entrar com este código vê e marca os mesmos itens, ao vivo.</p>
    <div class="code n">${esc(l.codigo)}</div>
    <button type="button" class="btn pri big" id="shConv">Enviar convite</button>
    <h3>Quem está na lista</h3>
    <ul class="mem">${E.membros.map((m) => `<li><b>${esc(m.nome || 'Alguém')}</b><small>${m.papel === 'dono' ? 'dono' : 'participa'}</small></li>`).join('')}</ul>
    <div class="pa"><button type="button" class="btn" id="shX">Fechar</button></div>`);
}

function abrirConta() {
  painel(`<h2 id="shT">Minha conta</h2>
    <p><b>${esc(E.user.nome)}</b><br><span class="note">${esc(E.user.email)}</span></p>
    <p class="note">${dados.modo === 'demo' ? 'Modo demonstração: os dados ficam só neste aparelho.' : 'Seus dados ficam salvos na nuvem e aparecem em qualquer aparelho.'}</p>
    <h3>Usar como aplicativo</h3>
    <p class="note">No iPhone: abra o site no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início". No Android: menu do Chrome, "Adicionar à tela inicial".</p>
    <p class="note" style="margin-top:14px">ComprasTech · desenvolvido por <b>Robson Silva</b> (Rob Tech)</p>
    <div class="pa"><button type="button" class="btn" id="bSenha">Trocar senha</button><button type="button" class="btn" id="shX">Fechar</button><button type="button" class="btn dan" id="bSair">Sair da conta</button></div>`);
}

// Tela de senha nova (pelo link do e-mail ou em "Minha conta")
function abrirNovaSenha(doLink) {
  painel(`<h2 id="shT">${doLink ? 'Crie sua senha nova' : 'Trocar senha'}</h2>
    ${doLink ? '<p class="note" style="margin-bottom:12px">Você entrou pelo link do e-mail. Escolha a senha nova para continuar.</p>' : ''}
    <form id="fSenha" novalidate>
      <label class="fl">Senha nova<input id="ns1" type="password" autocomplete="new-password" minlength="6" required></label>
      <label class="fl">Repita a senha nova<input id="ns2" type="password" autocomplete="new-password" minlength="6" required></label>
      <p class="msg" id="nsMsg" role="status"></p>
      <div class="pa">${doLink ? '' : '<button type="button" class="btn" id="shX">Cancelar</button>'}<button class="btn pri" id="nsOk">Salvar senha nova</button></div>
    </form>`);
  setTimeout(() => { const i = $('ns1'); if (i) i.focus(); }, 60);
}

function abrirFinalizar() {
  const done = E.itens.filter((x) => x.pego);
  if (!done.length) { toast('Marque primeiro o que você pegou.'); return; }
  const tot = done.reduce((s, x) => s + linha(x), 0), sem = done.filter((x) => !x.preco).length;
  painel(`<h2 id="shT">Finalizar compra</h2>
    <div class="tag"><small>Total</small><b>${fmt(tot)}</b></div>
    <p class="note">${done.length} ${done.length === 1 ? 'item pego' : 'itens pegos'}${sem ? ` · ${sem} sem preço` : ''}. Os itens que faltam continuam na lista.</p>
    ${(() => { const l = listaAtual(), pg = l && pagTexto(l.pag_tipo, l.pag_nome), lim = l ? Number(l.limite) || 0 : 0;
      return (pg ? `<p class="note"><b>Pago com:</b> ${esc(pg)}</p>` : '') +
        (lim ? `<p class="note ${tot > lim ? 'alto' : ''}">${tot > lim ? `Passou ${fmt(tot - lim)} do limite de ${fmt(lim)}.` : `Dentro do limite: sobraram ${fmt(lim - tot)} de ${fmt(lim)}.`}</p>` : ''); })()}
    <label class="chk"><input type="checkbox" id="fTira" checked> Tirar os itens pegos da lista</label>
    <div class="pa"><button type="button" class="btn" id="shX">Voltar</button><button type="button" class="btn pri" id="fOk">Salvar no histórico</button></div>`);
}

async function finalizar() {
  const l = listaAtual(), done = E.itens.filter((x) => x.pego), tira = $('fTira').checked;
  $('fOk').disabled = true;
  const tot = Math.round(done.reduce((s, x) => s + linha(x), 0) * 100) / 100;
  const r = await tenta(() => dados.salvarCompra({
    lista_id: l.id, lista_nome: l.nome, total: tot, qtd_itens: done.length,
    pag_tipo: l.pag_tipo || '', pag_nome: l.pag_nome || '', limite: Number(l.limite) || 0, forma_id: l.forma_id || null,
    itens: done.map((x) => ({ nome: x.nome, marca: x.marca || '', qtd: x.qtd || 1, preco: x.preco || 0, categoria: catDe(x) })),
  }));
  fecha();
  if (!r) return;
  if (E.compras) E.compras.unshift({ ...r, total: Number(r.total) || 0 });
  // Se o limite da lista era o saldo do cartão no mês, ele passa a ser o que sobrou.
  const fm = l.forma_id && E.formas.find((f) => f.id === l.forma_id);
  const eraSaldo = fm && fm.limite > 0 && Math.abs((Number(l.limite) || 0) - restaNoMes(fm)) < 0.01;
  if (r.forma_id && E.formas.some((f) => f.id === r.forma_id)) E.uso[r.forma_id] = (E.uso[r.forma_id] || 0) + tot;
  if (eraSaldo) {
    const resta = restaNoMes(fm);
    if (await tenta(() => dados.definirPagamento(l.id, { pag_tipo: l.pag_tipo, pag_nome: l.pag_nome, limite: resta, forma_id: l.forma_id })) !== null) l.limite = resta;
  }
  if (tira) {
    const ids = done.map((x) => x.id);
    E.itens = E.itens.filter((x) => !ids.includes(x.id));
    render();
    await tenta(() => dados.apagarItens(ids));
  }
  toast('Compra de ' + fmt(tot) + ' salva no histórico.');
}

async function enviarTexto(txt, okMsg) {
  if (navigator.share) {
    try { await navigator.share({ text: txt }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(txt); toast(okMsg); }
  catch (e) {
    painel(`<h2 id="shT">Copiar</h2><p class="note">Selecione o texto e copie:</p><textarea id="cpT" style="margin-top:8px"></textarea><div class="pa"><button type="button" class="btn pri" id="shX">Fechar</button></div>`);
    $('cpT').value = txt;
  }
}

async function abrirLista(id) {
  if (E.unsub) E.unsub();
  E.unsub = null;
  E.listaId = id; E.itens = []; E.membros = [];
  try { localStorage.setItem('compras_lista', id || ''); } catch (e) { /* sem armazenamento */ }
  render();
  if (!id) return;
  const [its, ms] = await Promise.all([tenta(() => dados.itens(id)), tenta(() => dados.membros(id))]);
  if (E.listaId !== id) return;
  E.itens = (its || []).map(nItem);
  E.membros = ms || [];
  ultimoNivel[id] = undefined;
  E.unsub = dados.ouvirItens(id, (tipo, row) => {
    if (E.listaId !== id || !row) return;
    if (tipo === 'del') { E.itens = E.itens.filter((x) => x.id !== row.id); render(); }
    else poeItem(row);
  });
  render();
}

async function recarregarItens() {
  const id = E.listaId;
  if (!id) return;
  const [its, lr] = await Promise.all([tenta(() => dados.itens(id)), dados.listaPorId(id).catch(() => null)]);
  if (E.listaId !== id) return;
  const l = listaAtual();
  if (lr && l) Object.assign(l, lr);
  if (its) E.itens = its.map(nItem);
  render();
}



// ----- pagamento e limite -----
const TIPOS = {
  alimentacao: ['🧺', 'Vale-alimentação'], refeicao: ['🍽️', 'Vale-refeição'], credito: ['💳', 'Crédito'],
  debito: ['🏧', 'Débito'], pix: ['💠', 'Pix'], dinheiro: ['💵', 'Dinheiro'], outro: ['🪙', 'Outro'],
};
const pagTexto = (tipo, nome) => {
  const t = TIPOS[tipo];
  if (!t) return nome || '';
  return t[0] + ' ' + (nome ? nome + ' · ' + t[1] : t[1]);
};
const nivelLimite = (gasto, limite) => (!limite ? 'sem' : gasto > limite ? 'estourou' : gasto >= limite * 0.8 ? 'alerta' : 'ok');
const restaNoMes = (f) => (f && f.limite > 0 ? Math.max(0, f.limite - (E.uso[f.id] || 0)) : null);
let ultimoNivel = {};

function renderPagamento(tot, prev) {
  const l = listaAtual(), b = $('bPag');
  if (!l) { b.classList.add('hide'); return; }
  b.classList.remove('hide');
  const lim = Number(l.limite) || 0, t = TIPOS[l.pag_tipo];
  const pag = t ? t[0] + ' ' + (l.pag_nome || t[1]) : l.pag_nome || '';
  if (!lim && !pag) { b.className = 'pagb vazio'; b.innerHTML = '<span>＋ Forma de pagamento e limite</span>'; ultimoNivel[l.id] = 'sem'; return; }
  const nv = nivelLimite(tot, lim);
  let txt = '';
  if (lim) {
    if (nv === 'estourou') txt = `passou ${fmt(tot - lim)} do limite de ${fmt(lim)}`;
    else txt = `restam ${fmt(lim - tot)} de ${fmt(lim)}`;
    if (nv !== 'estourou' && prev > lim) txt += ` · o previsto passa ${fmt(prev - lim)}`;
  } else txt = 'sem limite';
  b.className = 'pagb ' + nv;
  b.innerHTML = `<span class="pt">${esc(pag || 'Limite')}</span><span class="pv">${esc(txt)}</span>${lim ? `<span class="lbar"><i style="width:${Math.min(100, (tot / lim) * 100).toFixed(1)}%"></i></span>` : ''}`;
  // Avisa uma vez quando chega perto (80%) e quando passa do limite.
  const antes = ultimoNivel[l.id];
  ultimoNivel[l.id] = nv;
  if (antes && antes !== nv) {
    if (nv === 'alerta' && antes === 'ok') { toast(`Atenção: já usou ${Math.round((tot / lim) * 100)}% do limite (${fmt(lim)}).`); vibra(); }
    if (nv === 'estourou') { toast(`Passou do limite! O carrinho está ${fmt(tot - lim)} acima de ${fmt(lim)}.`); vibra(); }
  }
}
const vibra = () => { if (navigator.vibrate) { try { navigator.vibrate([30, 60, 30]); } catch (e) { /* sem vibração */ } } };

let editPag = null;
function abrirPagamento() {
  const l = listaAtual();
  if (!l) return;
  editPag = { tipo: l.pag_tipo || '', forma_id: l.forma_id && E.formas.some((f) => f.id === l.forma_id) ? l.forma_id : null };
  const cartoes = E.formas.map((f) => {
    const r = restaNoMes(f);
    return `<button type="button" class="chip${editPag.forma_id === f.id ? ' on' : ''}" data-fm="${esc(f.id)}">${esc(pagTexto(f.tipo, f.nome))}${r !== null ? ` · restam ${esc(fmt(r))}` : ''}</button>`;
  }).join('');
  painel(`<h2 id="shT">Pagamento e limite</h2>
    <p class="note" style="margin-bottom:6px">Vale para a lista "${esc(l.nome)}"${E.membros.length > 1 ? ' e para todos que participam dela' : ''}.</p>
    ${cartoes ? `<h3>Meus cartões</h3><div class="chips wrap" id="pgCartoes">${cartoes}</div>` : ''}
    <h3>Forma de pagamento</h3>
    <div class="chips wrap" id="pgTipos">${Object.entries(TIPOS).map(([k, [e, n]]) => `<button type="button" class="chip${editPag.tipo === k ? ' on' : ''}" data-tp="${k}">${e} ${esc(n)}</button>`).join('')}</div>
    <label class="fl">Nome do cartão (opcional)<input id="pgNome" maxlength="40" placeholder="Ex.: Nubank, Alelo, VR" value="${esc(l.pag_nome || '')}"></label>
    <label class="fl">Limite desta compra<input id="pgLim" inputmode="decimal" placeholder="Sem limite" value="${esc(ed(l.limite))}"></label>
    <p class="note" id="pgInfo"></p>
    <div id="pgNovo"${editPag.forma_id ? ' class="hide"' : ''}>
      <label class="chk"><input type="checkbox" id="pgSalvar"> Guardar em Meus cartões</label>
      <label class="fl hide" id="pgMensalL">Limite por mês desse cartão (opcional)<input id="pgMensal" inputmode="decimal" placeholder="Ex.: 600,00"></label>
    </div>
    <div class="pa">
      <button type="button" class="btn" id="shX">Cancelar</button>
      ${l.limite || l.pag_tipo ? '<button type="button" class="btn dan" id="pgTira">Tirar</button>' : ''}
      <button type="button" class="btn pri" id="pgOk">Salvar</button>
    </div>
    ${editPag.forma_id ? '<button type="button" class="lnk" id="pgApagaCartao">Tirar este cartão de Meus cartões</button>' : ''}`);
  infoCartao();
}
function infoCartao() {
  const f = editPag && E.formas.find((x) => x.id === editPag.forma_id), el = $('pgInfo');
  if (!el) return;
  el.textContent = f && f.limite > 0
    ? `${f.nome || TIPOS[f.tipo][1]}: já usou ${fmt(E.uso[f.id] || 0)} de ${fmt(f.limite)} este mês.`
    : '';
}
function escolheCartao(id) {
  const f = E.formas.find((x) => x.id === id);
  if (!f) return;
  editPag = { tipo: f.tipo, forma_id: f.id };
  $('pgNome').value = f.nome || '';
  const r = restaNoMes(f);
  if (r !== null) $('pgLim').value = ed(r);
  marcaChips();
  $('pgNovo').classList.add('hide');
  infoCartao();
}
function marcaChips() {
  document.querySelectorAll('#pgTipos [data-tp]').forEach((b) => b.classList.toggle('on', b.dataset.tp === editPag.tipo));
  document.querySelectorAll('#pgCartoes [data-fm]').forEach((b) => b.classList.toggle('on', b.dataset.fm === editPag.forma_id));
}
async function salvarPagamento(tirar) {
  const l = listaAtual();
  if (!l) return;
  let p = { pag_tipo: '', pag_nome: '', limite: 0, forma_id: null };
  if (!tirar) {
    p = { pag_tipo: editPag.tipo, pag_nome: $('pgNome').value.trim(), limite: num($('pgLim').value), forma_id: editPag.forma_id };
    if (!p.pag_tipo && p.pag_nome) p.pag_tipo = 'outro';
    if (!p.forma_id && $('pgSalvar').checked && p.pag_tipo) {
      const f = await tenta(() => dados.salvarForma({ nome: p.pag_nome, tipo: p.pag_tipo, limite: num($('pgMensal').value) }));
      if (f) { E.formas.push({ ...f, limite: Number(f.limite) || 0 }); p.forma_id = f.id; }
    }
  }
  $('pgOk').disabled = true;
  if (await tenta(() => dados.definirPagamento(l.id, p)) !== null) {
    Object.assign(l, p);
    ultimoNivel[l.id] = undefined;
    fecha(); render();
    toast(tirar ? 'Limite e pagamento retirados.' : 'Pagamento e limite salvos.');
  } else $('pgOk').disabled = false;
}


// ----- dividir a conta -----
// Cada item é dividido entre as pessoas marcadas nele (nenhuma marcada = todos).
// O que sobra do total, sem item, é dividido entre todos.
let DV = null;
const ehVoce = () => (E.user && E.user.nome) || 'Eu';
function nomesSalvos() { try { return JSON.parse(localStorage.getItem('compras_div_nomes') || '[]'); } catch (e) { return []; } }
function guardaNomes() { try { localStorage.setItem('compras_div_nomes', JSON.stringify(DV.pessoas)); } catch (e) { /* ok */ } }

function abrirDivisao(fonte) {
  let itens, total, titulo;
  if (fonte === 'lista') {
    const l = listaAtual(), pegos = E.itens.filter((x) => x.pego);
    const base = (pegos.length ? pegos : E.itens).filter((x) => x.preco);
    itens = base.map((x) => ({ nome: x.nome + ((x.qtd || 1) > 1 ? ' (' + x.qtd + ')' : ''), valor: Math.round(linha(x) * 100) / 100, quem: [] }));
    total = itens.reduce((s, x) => s + x.valor, 0);
    titulo = l ? l.nome : 'Compra';
  } else {
    const c = fonte;
    itens = (Array.isArray(c.itens) ? c.itens : []).filter((i) => Number(i.preco))
      .map((i) => ({ nome: i.nome + ((i.qtd || 1) > 1 ? ' (' + i.qtd + ')' : ''), valor: Math.round(Number(i.preco) * (i.qtd || 1) * 100) / 100, quem: [] }));
    total = Number(c.total) || 0;
    titulo = (c.lista_nome || 'Compra') + ' de ' + new Date(c.feita_em).toLocaleDateString('pt-BR');
  }
  const salvos = nomesSalvos();
  const n = Math.max(2, Math.min(salvos.length || 2, 20));
  DV = { titulo, total: Math.round(total * 100) / 100, itens, pessoas: Array.from({ length: n }, (_, i) => salvos[i] || (i === 0 ? ehVoce() : 'Pessoa ' + (i + 1))) };
  painel(`<h2 id="shT">Dividir a conta</h2>
    <p class="note" style="margin-bottom:10px">${esc(DV.titulo)}</p>
    <div class="two">
      <label class="fl">Valor total<input id="dvTot" inputmode="decimal" value="${esc(ed(DV.total))}" placeholder="0,00"></label>
      <div class="fl">Pessoas<div class="stp"><button type="button" class="btn" data-dv="-1" aria-label="Menos uma pessoa">−</button><input id="dvN" type="number" inputmode="numeric" min="1" max="20" value="${DV.pessoas.length}" aria-label="Quantidade de pessoas"><button type="button" class="btn" data-dv="1" aria-label="Mais uma pessoa">+</button></div></div>
    </div>
    <h3>Quem participa</h3>
    <div class="dvp" id="dvPes"></div>
    <h3>De quem é cada item</h3>
    <p class="note" style="margin:-2px 0 8px">Sem ninguém marcado, o item é dividido entre todos. Se foi só de alguém (uma bebida, um doce…), toque no nome de quem consumiu.</p>
    <div id="dvItens"></div>
    <form class="dvx" id="fDvExtra"><input id="dvxN" placeholder="Outro item individual (ex.: Cerveja)" maxlength="40" aria-label="Nome do item"><input id="dvxV" inputmode="decimal" placeholder="R$" aria-label="Valor"><button class="btn">Pôr</button></form>
    <h3>Quanto cada um paga</h3>
    <div id="dvRes" class="dvr"></div>
    <div class="pa"><button type="button" class="btn" id="shX">Fechar</button><button type="button" class="btn pri" id="dvEnvia">Enviar a divisão</button></div>`);
  desenhaPessoas(); desenhaItensDv(); calculaDv();
}

function desenhaPessoas() {
  $('dvPes').innerHTML = DV.pessoas.map((p, i) => `<input data-pi="${i}" value="${esc(p)}" maxlength="24" aria-label="Nome da pessoa ${i + 1}">`).join('');
}
function desenhaItensDv() {
  const ini = (p) => esc(p.trim().split(/\s+/)[0] || '?');
  $('dvItens').innerHTML = DV.itens.length ? DV.itens.map((it, k) => `<div class="dvi">
      <div class="dvh"><span>${esc(it.nome)}</span><b class="n">${fmt(it.valor)}</b>${it.extra ? `<button type="button" class="lnk sm" data-dxr="${k}" aria-label="Tirar ${esc(it.nome)}">tirar</button>` : ''}</div>
      <div class="chips wrap">${DV.pessoas.map((p, i) => `<button type="button" class="chip sm${it.quem.includes(i) ? ' on' : ''}" data-it="${k}" data-ip="${i}" aria-pressed="${it.quem.includes(i)}">${ini(p)}</button>`).join('')}</div>
    </div>`).join('') : '<p class="note">Nenhum item com preço. Use o campo abaixo pra pôr algo individual, ou só divida o total.</p>';
}

// Divide em centavos sem perder nenhum: quem fica com as sobras são os primeiros.
function partes(valorCent, idx) {
  const out = {}, n = idx.length;
  if (!n) return out;
  const base = Math.trunc(valorCent / n);
  let resto = valorCent - base * n;
  idx.forEach((i) => { out[i] = base + (resto > 0 ? 1 : resto < 0 ? -1 : 0); if (resto > 0) resto--; else if (resto < 0) resto++; });
  return out;
}
function calculaDv() {
  const n = DV.pessoas.length, todos = [...Array(n).keys()];
  const cent = Array(n).fill(0), so = Array.from({ length: n }, () => []);
  let somaItens = 0;
  DV.itens.forEach((it) => {
    const quem = it.quem.filter((i) => i < n), alvo = quem.length ? quem : todos, v = Math.round(it.valor * 100);
    somaItens += v;
    const p = partes(v, alvo);
    alvo.forEach((i) => { cent[i] += p[i]; if (quem.length) so[i].push(it.nome + (quem.length > 1 ? ' (dividido)' : '')); });
  });
  const totCent = Math.round(DV.total * 100), resto = totCent - somaItens;
  const pr = partes(resto, todos);
  todos.forEach((i) => { cent[i] += pr[i]; });
  DV.res = todos.map((i) => ({ nome: DV.pessoas[i], valor: cent[i] / 100, so: so[i] }));
  const aviso = resto < 0 ? `<p class="note alto">Os itens somam ${fmt(somaItens / 100)}, mais que o total digitado. Confira o valor total.</p>` : '';
  $('dvRes').innerHTML = aviso + DV.res.map((r) => `<div class="dvl"><span><b>${esc(r.nome)}</b>${r.so.length ? `<small>inclui ${esc(r.so.join(', '))}</small>` : ''}</span><b class="n">${fmt(r.valor)}</b></div>`).join('') +
    `<div class="dvl tot"><span>Total</span><b class="n">${fmt(DV.total)}</b></div>`;
}
function mudaPessoas(n) {
  n = Math.max(1, Math.min(20, n || 1));
  while (DV.pessoas.length < n) DV.pessoas.push(DV.pessoas.length === 0 ? ehVoce() : 'Pessoa ' + (DV.pessoas.length + 1));
  DV.pessoas.length = n;
  DV.itens.forEach((it) => { it.quem = it.quem.filter((i) => i < n); });
  $('dvN').value = n;
  desenhaPessoas(); desenhaItensDv(); calculaDv(); guardaNomes();
}
function textoDivisao() {
  return `Divisão: ${DV.titulo}\nTotal: ${fmt(DV.total)} · ${DV.pessoas.length} pessoas\n\n` +
    DV.res.map((r) => `• ${r.nome}: ${fmt(r.valor)}${r.so.length ? ' (inclui ' + r.so.join(', ') + ')' : ''}`).join('\n') +
    '\n\nFeito no ComprasTech';
}


// ----- cupom fiscal -----
// Foto do cupom -> IA lê os itens -> tela de conferência -> preços na lista
let CP = null;
const UN_PESO = ['KG', 'G', 'L', 'ML', 'LT', 'MT', 'M'];
const tokens = (s) => norm(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((w) => w.length > 1 && !['de', 'da', 'do', 'com', 'sem', 'para', 'pra', 'un', 'kg', 'ml'].includes(w)).map((w) => w.replace(/(oes|aes|es|s)$/, ''));
function parecido(a, b) {
  const ta = tokens(a), tb = new Set(tokens(b));
  if (!ta.length || !tb.size) return 0;
  return ta.filter((w) => tb.has(w)).length / ta.length;
}
const titulo = (s) => { const x = String(s || '').trim().toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };
const toData = (b) => new Promise((ok, falha) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => falha(new Error('Não deu pra ler a foto.')); f.readAsDataURL(b); });

function abrirCupom() {
  CP = null;
  painel(`<h2 id="shT">Ler cupom fiscal</h2>
    <p class="note">Tire uma foto do cupom inteiro, bem de perto e com boa luz. O app lê os itens e os preços, e você confere antes de aplicar na lista.</p>
    <div class="cpdica"><span aria-hidden="true">🧾</span><div><b>Dica</b><br>Cupom comprido? Dobre ou tire a foto em duas partes, uma de cada vez.</div></div>
    <p class="note" id="cpSaldo"></p>
    <p class="msg" id="cpMsg" role="status"></p>
    <div class="pa"><button type="button" class="btn" id="shX">Cancelar</button><button type="button" class="btn pri" id="cpFoto">Tirar foto do cupom</button></div>`);
  dados.cupomStatus().then((s) => {
    const el = $('cpSaldo');
    if (!s || !el) return;
    let txt = '', bloqueia = false;
    if (!s.ativo) { txt = 'A leitura de cupom está desligada no momento.'; bloqueia = true; }
    else if (!s.confirmado) { txt = 'Confirme seu e-mail pra usar a leitura de cupom.'; bloqueia = true; }
    else if (s.restam_dia <= 0) { txt = s.site_dia >= s.total_dia ? 'A leitura de cupom atingiu o limite de hoje. Tente amanhã.' : (s.usados_mes >= s.por_mes ? `Você já leu ${s.por_mes} cupons este mês, o máximo por mês.` : `Você já leu ${s.por_dia} cupons hoje. Amanhã libera de novo.`); bloqueia = true; }
    else txt = s.admin ? `Você é administrador: sem limite pessoal (${s.restam_dia} leituras livres no site hoje).` : `Você ainda pode ler ${s.restam_dia} ${s.restam_dia === 1 ? 'cupom' : 'cupons'} hoje (até ${s.por_mes} por mês).`;
    el.textContent = txt;
    if (bloqueia && $('cpFoto')) $('cpFoto').disabled = true;
  }).catch(() => {});
}

async function leFotoCupom(file) {
  const msg = $('cpMsg'), b = $('cpFoto');
  if (!msg) return;
  b.disabled = true; msg.textContent = 'Lendo o cupom… isso leva uns 10 segundos.';
  try {
    const img = await reduz(file, 1600);
    const d = await dados.lerCupom(await toData(img));
    montaConferencia(d);
  } catch (e) {
    msg.textContent = e.message || 'Não deu pra ler o cupom.';
    b.disabled = false; b.textContent = 'Tentar outra foto';
  }
}

function montaConferencia(d) {
  // liga cada item do cupom ao item da lista mais parecido (cada item da lista uma vez só)
  const usados = new Set();
  const pares = [];
  d.itens.forEach((c, k) => E.itens.forEach((x) => {
    const s = Math.max(parecido(x.nome, c.nome), parecido(x.nome, c.cupom) * 0.9);
    if (s >= 0.5) pares.push([s + (x.pego ? 0 : 0.01), k, x.id]);
  }));
  pares.sort((a, b) => b[0] - a[0]);
  const destino = d.itens.map(() => 'novo');
  pares.forEach(([, k, id]) => { if (destino[k] === 'novo' && !usados.has(id)) { destino[k] = id; usados.add(id); } });
  CP = { ...d, destino };
  desenhaConferencia();
}

function desenhaConferencia() {
  const d = CP, soma = d.itens.reduce((s, i) => s + i.valor, 0);
  const ops = (k) => `<option value="novo"${CP.destino[k] === 'novo' ? ' selected' : ''}>＋ Novo item na lista</option><option value="fora"${CP.destino[k] === 'fora' ? ' selected' : ''}>Não usar</option>` +
    E.itens.map((x) => `<option value="${esc(x.id)}"${CP.destino[k] === x.id ? ' selected' : ''}>${esc(icone(x) + ' ' + x.nome)}</option>`).join('');
  const ligados = CP.destino.filter((v) => v !== 'novo' && v !== 'fora').length, novos = CP.destino.filter((v) => v === 'novo').length;
  painel(`<h2 id="shT">Conferir o cupom</h2>
    <p class="note">${esc([d.loja, d.data].filter(Boolean).join(' · ') || 'Cupom lido')}</p>
    <div class="tag" style="margin:8px 0 4px"><small>Total do cupom</small><b>${fmt(d.total || soma)}</b></div>
    ${d.desconto ? `<p class="note">Desconto no cupom: ${fmt(d.desconto)}</p>` : ''}
    ${d.total && Math.abs(d.total - soma) > 0.05 && Math.abs(d.total - (soma - (d.desconto || 0))) > 0.05 ? `<p class="note alto">A soma dos itens lidos (${fmt(soma)}) é diferente do total. Confira se faltou algum item.</p>` : ''}
    <p class="note" style="margin:10px 0 8px">${ligados} ${ligados === 1 ? 'item encontrado' : 'itens encontrados'} na sua lista · ${novos} ${novos === 1 ? 'novo' : 'novos'}. Troque onde estiver errado.</p>
    <div class="cpl">${d.itens.map((c, k) => `<div class="cpi${CP.destino[k] === 'fora' ? ' fora' : ''}">
      <div class="cph"><span class="th emo" aria-hidden="true">${icone({ nome: c.nome, categoria: adivinha(c.nome) })}</span>
        <span class="cpn"><b>${esc(c.nome)}</b><small>${esc(c.cupom)} · ${esc(String(c.qtd).replace('.', ','))} ${esc(c.un)}</small></span>
        <b class="n">${fmt(c.valor)}</b></div>
      <label class="cps"><span>Na lista:</span><select data-cp="${k}" aria-label="Onde pôr ${esc(c.nome)}">${ops(k)}</select></label>
    </div>`).join('')}</div>
    <div class="pa"><button type="button" class="btn" id="shX">Cancelar</button><button type="button" class="btn pri" id="cpOk">Aplicar na lista</button></div>`);
}

async function aplicaCupom() {
  const l = listaAtual();
  if (!l || !CP) return;
  $('cpOk').disabled = true;
  const agora = new Date().toISOString();
  let atual = 0, novos = 0;
  for (let k = 0; k < CP.itens.length; k++) {
    const c = CP.itens[k], dst = CP.destino[k];
    if (dst === 'fora') continue;
    const peso = UN_PESO.includes(c.un) || Math.abs(c.qtd - Math.round(c.qtd)) > 0.001;
    const qtd = peso ? 1 : Math.max(1, Math.round(c.qtd));
    const preco = Math.round((peso ? c.valor : (c.unit || c.valor / qtd)) * 100) / 100;
    const pegou = { pego: true, pego_em: agora, pego_por_nome: E.user.nome };
    if (dst === 'novo') {
      const nome = titulo(c.nome), cat = adivinha(nome);
      const f = E.freq.find((y) => norm(y.nome) === norm(nome));
      const r = await tenta(() => dados.criarItem({ lista_id: l.id, nome, marca: c.marca || '', categoria: cat, qtd, preco, foto_url: f ? f.foto_url : '', frequente_id: f ? f.id : null, ordem: 0, ...pegou }));
      if (r) { const x = nItem(r); E.itens.push(x); novos++; }
    } else {
      const x = E.itens.find((y) => y.id === dst);
      if (!x) continue;
      const r = await tenta(() => dados.alterarItem(x.id, { preco, qtd, ...pegou }));
      if (r) { Object.assign(x, nItem(r)); atualizaPrecoFreq(x, preco); atual++; }
    }
  }
  fecha(); render();
  toast(`Cupom aplicado: ${atual} ${atual === 1 ? 'item atualizado' : 'itens atualizados'}${novos ? `, ${novos} ${novos === 1 ? 'novo' : 'novos'}` : ''}. Agora é só Finalizar compra.`);
}

// ----- administração -----
const dataBR = (d) => (d ? new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const quando = (d) => {
  if (!d) return 'nunca entrou';
  const min = (Date.now() - new Date(d).getTime()) / 60000;
  if (min < 60) return 'ativo agora há pouco';
  if (min < 1440) return 'entrou há ' + Math.round(min / 60) + ' h';
  const dias = Math.round(min / 1440);
  return 'entrou há ' + dias + (dias === 1 ? ' dia' : ' dias');
};

async function carregaAdmin() {
  const [n, us, ls, cc, cs] = await Promise.all([
    tenta(() => dados.adminNumeros()), tenta(() => dados.adminUsuarios()), tenta(() => dados.adminListas()),
    dados.cupomConfig ? dados.cupomConfig().catch(() => null) : null, dados.cupomStatus().catch(() => null),
  ]);
  E.adm = { n: n || {}, us: (us || []).map((u) => ({ ...u, gasto: Number(u.gasto) || 0 })), ls: ls || [], busca: E.adm ? E.adm.busca : '', cc, cs };
}

async function renderAdmin() {
  const el = $('adm');
  if (!E.admin) { el.innerHTML = '<p class="empty">Área só para administradores.</p>'; return; }
  if (!E.adm) {
    el.innerHTML = '<p class="empty">Carregando…</p>';
    await carregaAdmin();
    if (E.view === 'admin') renderAdmin();
    return;
  }
  const { n, us, ls } = E.adm;
  const novos = Array.isArray(n.novos) ? n.novos : [];
  const maxN = Math.max(1, ...novos.map((d) => d.n));
  el.innerHTML = `
    <p class="sist" id="admSist"><i></i><span>Verificando o sistema…</span></p>
    <div class="kpi4">
      <div><small>Usuários</small><b class="n">${esc(n.usuarios ?? 0)}</b><span>${esc(n.ativos_7d ?? 0)} entraram nos últimos 7 dias${n.bloqueados ? ' · ' + esc(n.bloqueados) + ' bloqueados' : ''}</span></div>
      <div><small>Listas</small><b class="n">${esc(n.listas ?? 0)}</b><span>${esc(n.compartilhadas ?? 0)} compartilhadas · ${esc(n.itens ?? 0)} itens</span></div>
      <div><small>Compras finalizadas</small><b class="n">${esc(n.compras ?? 0)}</b><span>registradas no histórico</span></div>
      <div><small>Gasto registrado</small><b class="n">${fmt(n.gasto)}</b><span>soma de todas as compras</span></div>
    </div>
    ${E.adm.cc ? `<div class="sec"><span>Leitura de cupom (IA)</span><span>${esc(E.adm.cs ? E.adm.cs.site_dia : 0)} de ${esc(E.adm.cc.total_dia)} hoje</span></div>
    <form class="cpcfg" id="fCupomCfg">
      <label class="chk"><input type="checkbox" id="ccAtivo"${E.adm.cc.ativo ? ' checked' : ''}> Leitura de cupom ligada</label>
      <div class="cpcg">
        <label class="fl">Por pessoa, por dia<input id="ccDia" type="number" inputmode="numeric" min="0" max="1000" value="${esc(E.adm.cc.por_dia)}"></label>
        <label class="fl">Por pessoa, por mês<input id="ccMes" type="number" inputmode="numeric" min="0" max="10000" value="${esc(E.adm.cc.por_mes)}"></label>
        <label class="fl">Site inteiro, por dia<input id="ccTot" type="number" inputmode="numeric" min="0" max="100000" value="${esc(E.adm.cc.total_dia)}"></label>
      </div>
      <p class="note">O limite do site inteiro protege contra contas falsas. Desligar para tudo na hora.</p>
      <button class="btn pri" id="ccOk">Salvar limites</button>
    </form>` : ''}
    <div class="sec"><span>Novos usuários por dia</span><span>últimos 14 dias</span></div>
    <div class="bars b14" role="img" aria-label="Novos usuários por dia nos últimos 14 dias">
      ${novos.map((d, i) => `<div class="bc${i === novos.length - 1 ? ' cur' : ''}"><span class="bv n">${d.n || ''}</span><div class="ba"><i style="height:${Math.max(1, (d.n / maxN) * 100).toFixed(1)}%"></i></div><span class="bl">${esc(String(d.dia).slice(8, 10))}</span></div>`).join('')}
    </div>
    <div class="chips" id="admTabs">
      <button class="chip${E.admTab === 'usuarios' ? ' on' : ''}" data-t="usuarios">Usuários (${us.length})</button>
      <button class="chip${E.admTab === 'listas' ? ' on' : ''}" data-t="listas">Listas (${ls.length})</button>
    </div>
    <div class="atools"><input id="admBusca" type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar" value="${esc(E.adm.busca)}"><button class="btn" id="admAtu">Atualizar</button></div>
    <div id="admLista" style="margin-top:10px">${listaAdminHTML()}</div>`;
  checaSistema();
}

// Pergunta ao /api/status se o site e o banco estão respondendo.
async function checaSistema() {
  const el = $('admSist');
  if (!el) return;
  let txt = 'Não deu pra verificar agora', cls = 'erro';
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    const d = await r.json();
    if (d.status === 'online') { txt = 'Sistema online · o banco respondeu em ' + d.tempo_ms + ' ms'; cls = 'ok'; }
    else txt = 'Atenção: o banco de dados não está respondendo';
  } catch (e) { /* sem resposta */ }
  if (!$('admSist')) return;
  $('admSist').className = 'sist ' + cls;
  $('admSist').lastChild.textContent = txt;
}

function listaAdminHTML() {
  const { us, ls } = E.adm, q = norm(E.adm.busca);
  const fUs = us.filter((u) => !q || norm(u.nome + ' ' + u.email).includes(q));
  const fLs = ls.filter((l) => !q || norm(l.nome + ' ' + l.dono_nome + ' ' + l.dono_email).includes(q));
  return E.admTab === 'usuarios'
      ? (fUs.length ? fUs.map((u) => `<button class="urow" data-u="${esc(u.id)}"><span class="th">${esc((u.nome || u.email || '?').charAt(0).toUpperCase())}</span>
          <span><b>${esc(u.nome || 'Sem nome')}${u.admin ? '<span class="badge or">admin</span>' : ''}${u.bloqueado ? '<span class="badge red">bloqueado</span>' : ''}${u.id === E.user.id ? '<span class="badge">você</span>' : ''}</b><small>${esc(u.email)}</small><small>desde ${esc(dataBR(u.criado_em))} · ${esc(quando(u.ultimo_login))}</small></span>
          <span class="n">${esc(u.listas)}<small> ${Number(u.listas) === 1 ? 'lista' : 'listas'}</small></span></button>`).join('') : '<p class="empty">Ninguém encontrado.</p>')
      : (fLs.length ? fLs.map((l) => `<button class="urow" data-lista="${esc(l.id)}"><span class="th emo" aria-hidden="true">${iconeLista(l)}</span>
          <span><b>${esc(l.nome)}</b><small>de ${esc(l.dono_nome || l.dono_email || '—')}</small><small>${esc(l.membros)} ${Number(l.membros) === 1 ? 'pessoa' : 'pessoas'} · criada em ${esc(dataBR(l.criado_em))}</small></span>
          <span class="n">${esc(l.itens)}<small> ${Number(l.itens) === 1 ? 'item' : 'itens'}</small></span></button>`).join('') : '<p class="empty">Nenhuma lista encontrada.</p>');
}

function abrirUsuario(u) {
  const eu = u.id === E.user.id, listas = E.adm.ls.filter((l) => l.dono === u.id);
  painel(`<h2 id="shT">${esc(u.nome || 'Sem nome')}</h2>
    <p class="note">${esc(u.email)}<br>Conta criada em ${esc(dataBR(u.criado_em))} · ${esc(quando(u.ultimo_login))}</p>
    ${u.bloqueado ? '<p class="aviso">Esta conta está bloqueada e não consegue entrar no site.</p>' : ''}
    <div class="ustats"><div><small>Listas</small><b class="n">${esc(u.listas)}</b></div><div><small>Compras</small><b class="n">${esc(u.compras)}</b></div><div><small>Gasto</small><b class="n">${fmt(u.gasto)}</b></div></div>
    <h3>Listas de ${esc(u.nome || 'quem é dono')}</h3>
    ${listas.length ? `<div class="ll">${listas.map((l) => `<button class="lrow" data-abre="${esc(l.id)}"><b><span class="lic" aria-hidden="true">${iconeLista(l)}</span>${esc(l.nome)}</b><small>${esc(l.itens)} itens · abrir</small></button>`).join('')}</div>` : '<p class="note">Nenhuma lista.</p>'}
    <div class="pa">
      <button type="button" class="btn" id="shX">Fechar</button>
      ${eu || u.admin ? '' : `<button type="button" class="btn" id="uBloq" data-u="${esc(u.id)}">${u.bloqueado ? 'Desbloquear' : 'Bloquear'}</button>
      <button type="button" class="btn dan" id="uApaga" data-u="${esc(u.id)}">Apagar conta</button>`}
    </div>
    ${eu ? '<p class="note">Esta é a sua conta.</p>' : u.admin ? '<p class="note">Administradores não podem ser bloqueados nem apagados por aqui.</p>' : ''}`);
}

async function abrirListaAdmin(id) {
  let l = E.listas.find((x) => x.id === id);
  if (!l) {
    l = await tenta(() => dados.listaPorId(id));
    if (!l) return;
    l = { ...l, alheia: true };
    E.listas.push(l);
  }
  fecha();
  E.view = 'lista';
  window.scrollTo(0, 0);
  await abrirLista(id);
}

// ---------- 5. Eventos ----------
document.querySelectorAll('.bnav button').forEach((b) => b.addEventListener('click', () => {
  E.view = b.dataset.v; $('sug').innerHTML = ''; render(); window.scrollTo(0, 0);
}));
$('bListas').onclick = abrirListas;
$('bShare').onclick = abrirShare;
$('bConta').onclick = abrirConta;
$('bFim').onclick = abrirFinalizar;
$('bCupom').onclick = abrirCupom;
$('bDiv').onclick = () => {
  if (!E.itens.some((x) => x.preco)) { toast('Ponha o preço dos itens pra dividir, ou digite o total no próximo passo.'); }
  abrirDivisao('lista');
};
$('bPag').onclick = abrirPagamento;
$('bEnvia').onclick = () => {
  const l = listaAtual(), p = E.itens.filter((x) => !x.pego);
  if (!p.length) { toast('Não falta nada.'); return; }
  const grupos = CATS.map((c) => [c, p.filter((x) => catDe(x) === c)]).filter((g) => g[1].length);
  const txt = (l ? l.nome : 'Lista de compras') + '\n' + grupos.map(([c, xs]) => '\n' + c + '\n' + xs.map((x) => '• ' + x.nome + (x.qtd > 1 ? ' (' + x.qtd + ')' : '')).join('\n')).join('\n');
  enviarTexto(txt, 'Lista copiada. É só colar no WhatsApp.');
};

// Adicionar pela barra de cima
$('fAdd').addEventListener('submit', async (e) => {
  e.preventDefault();
  const n = $('aN').value.trim();
  if (!n) return;
  const q = qtdOk($('aQ').value);
  $('aN').value = ''; $('aQ').value = 1; $('sug').innerHTML = '';
  if (E.view === 'frequentes') {
    if (E.freq.some((f) => norm(f.nome) === norm(n))) { toast(n + ' já está nos frequentes.'); return; }
    await salvaFreq({ nome: n, marca: '', categoria: adivinha(n), preco: 0, qtd_padrao: q, foto_url: '' });
  } else await adicionar({ nome: n, qtd: q });
});
$('aN').addEventListener('input', renderSug);
$('sug').addEventListener('click', (e) => {
  const b = e.target.closest('[data-f]');
  if (!b) return;
  const f = E.freq.find((y) => y.id === b.dataset.f);
  if (!f) return;
  $('aN').value = ''; $('sug').innerHTML = '';
  adicionar({ nome: f.nome, qtd: f.qtd_padrao || 1, freq: f });
});
$('aFoto').onclick = () => { alvoFoto = 'novo'; $('file').click(); };
$('file').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (alvoFoto === 'cupom') { leFotoCupom(f); return; }
  if (alvoFoto === 'novo') {
    abrirItem({ nome: '', marca: '', categoria: 'Outros', qtd: 1, qtd_padrao: 1, preco: 0, foto_url: '' },
      { novo: true, tipo: E.view === 'frequentes' ? 'freq' : 'item', deFoto: true });
  }
  anexaFoto(f);
});

// Lista: tocar, digitar preço, deslizar
let sw = null, ignoraClique = false;
const lista = $('list');
lista.addEventListener('click', (e) => {
  if (ignoraClique) return;
  const b = e.target.closest('[data-a]');
  if (!b || b.dataset.a === 'pr') return;
  const x = E.itens.find((y) => y.id === b.closest('.it').dataset.id);
  if (!x) return;
  if (b.dataset.a === 'ck') marcar(x);
  else abrirItem(x);
});
lista.addEventListener('change', (e) => {
  if (e.target.dataset.a !== 'pr') return;
  const x = E.itens.find((y) => y.id === e.target.closest('.it').dataset.id);
  if (!x) return;
  const p = num(e.target.value);
  if (p !== x.preco) { alterar(x, { preco: p }); atualizaPrecoFreq(x, p); }
});
lista.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.a === 'pr') e.target.blur(); });
lista.addEventListener('focusout', () => setTimeout(() => { if (adiado) render(); }, 250));

lista.addEventListener('pointerdown', (e) => {
  const r = e.target.closest('.it');
  if (!r || e.button > 0 || arrastando || e.target.closest('input,.hd')) return;
  sw = { r, fr: r.querySelector('.fr'), x: e.clientX, y: e.clientY, dx: 0, on: false, pid: e.pointerId };
});
lista.addEventListener('pointermove', (e) => {
  if (!sw || e.pointerId !== sw.pid) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
    if (Math.abs(dx) < 12) return;
    sw.on = true;
    sw.r.classList.add('sw');
    try { sw.r.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
  }
  sw.dx = dx;
  sw.fr.style.transform = `translateX(${dx}px)`;
  sw.r.dataset.dir = dx > 0 ? 'r' : 'l';
  sw.r.classList.toggle('arm', Math.abs(dx) > 90);
});
const fimDeslize = () => {
  if (!sw) return;
  const s = sw;
  sw = null;
  if (!s.on) return;
  s.fr.style.transform = '';
  s.r.classList.remove('sw', 'arm');
  delete s.r.dataset.dir;
  ignoraClique = true;
  setTimeout(() => { ignoraClique = false; }, 60);
  const x = E.itens.find((y) => y.id === s.r.dataset.id);
  if (!x) return;
  if (s.dx > 90) marcar(x);
  else if (s.dx < -90) apagar(x);
};
lista.addEventListener('pointerup', fimDeslize);
lista.addEventListener('pointercancel', fimDeslize);

// Frequentes
$('fS').addEventListener('input', renderFreq);
$('fCats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-c]');
  if (b) { E.fCat = b.dataset.c; renderFreq(); }
});
$('freq').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const f = E.freq.find((y) => y.id === b.closest('.fc').dataset.id);
  if (!f) return;
  if (b.dataset.a === 'ad') adicionar({ nome: f.nome, qtd: f.qtd_padrao || 1, freq: f });
  else abrirItem(f, { tipo: 'freq' });
});

// Histórico: apagar uma compra (toque duas vezes)
$('hist').addEventListener('click', async (e) => {
  const dv = e.target.closest('[data-dvc]');
  if (dv) { const c = E.compras.find((x) => x.id === dv.dataset.dvc); if (c) abrirDivisao(c); return; }
  const b = e.target.closest('[data-del]');
  if (!b) return;
  if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Toque de novo para apagar'; return; }
  const id = b.dataset.del;
  if (await tenta(() => dados.apagarCompra(id)) !== null) { E.compras = E.compras.filter((c) => c.id !== id); renderHist(); }
});


// Administração
$('adm').addEventListener('click', async (e) => {
  const t = e.target.closest('[data-t]');
  if (t) { E.admTab = t.dataset.t; renderAdmin(); return; }
  if (e.target.closest('#admAtu')) { E.adm = null; renderAdmin(); return; }
  const u = e.target.closest('[data-u]');
  if (u) { const x = E.adm.us.find((y) => y.id === u.dataset.u); if (x) abrirUsuario(x); return; }
  const l = e.target.closest('[data-lista]');
  if (l) abrirListaAdmin(l.dataset.lista);
});
$('adm').addEventListener('submit', async (e) => {
  if (e.target.id !== 'fCupomCfg') return;
  e.preventDefault();
  const lim = (id, max) => Math.max(0, Math.min(max, parseInt($(id).value, 10) || 0));
  const c = { ativo: $('ccAtivo').checked, por_dia: lim('ccDia', 1000), por_mes: lim('ccMes', 10000), total_dia: lim('ccTot', 100000) };
  $('ccOk').disabled = true;
  if (await tenta(() => dados.salvarCupomConfig(c)) !== null) { Object.assign(E.adm.cc, c); toast(c.ativo ? 'Limites da leitura de cupom salvos.' : 'Leitura de cupom desligada.'); }
  $('ccOk').disabled = false;
});
$('adm').addEventListener('input', (e) => {
  if (e.target.id !== 'admBusca') return;
  E.adm.busca = e.target.value;
  $('admLista').innerHTML = listaAdminHTML();
});

// Painel de baixo
const pn = $('pn');
pn.addEventListener('click', async (e) => {
  const lr = e.target.closest('[data-l]');
  if (lr) { fecha(); abrirLista(lr.dataset.l); return; }
  const ipb = e.target.closest('[data-ip]');
  if (ipb && DV) {
    const it = DV.itens[+ipb.dataset.it], i = +ipb.dataset.ip;
    it.quem = it.quem.includes(i) ? it.quem.filter((x) => x !== i) : [...it.quem, i];
    ipb.classList.toggle('on'); ipb.setAttribute('aria-pressed', it.quem.includes(i));
    calculaDv(); return;
  }
  const dvb = e.target.closest('[data-dv]');
  if (dvb && DV) { mudaPessoas(DV.pessoas.length + Number(dvb.dataset.dv)); return; }
  const dxr = e.target.closest('[data-dxr]');
  if (dxr && DV) { DV.itens.splice(+dxr.dataset.dxr, 1); desenhaItensDv(); calculaDv(); return; }
  const tp = e.target.closest('[data-tp]');
  if (tp) { editPag.tipo = tp.dataset.tp; editPag.forma_id = null; $('pgNovo').classList.remove('hide'); marcaChips(); infoCartao(); return; }
  const fmc = e.target.closest('[data-fm]');
  if (fmc) { escolheCartao(fmc.dataset.fm); return; }
  const ic = e.target.closest('[data-ic]');
  if (ic) {
    const l = listaAtual();
    if (!l) return;
    const novo = ic.dataset.ic;
    if (await tenta(() => dados.editarLista(l.id, { icone: novo })) !== null) {
      l.icone = novo;
      pn.querySelectorAll('[data-ic]').forEach((b) => { const on = b.dataset.ic === novo; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      const row = pn.querySelector('.lrow.on .lic');
      if (row) row.textContent = iconeLista(l);
      render();
    }
    return;
  }
  const ab = e.target.closest('[data-abre]');
  if (ab) { abrirListaAdmin(ab.dataset.abre); return; }
  const st = e.target.closest('[data-s]');
  if (st) { const q = $('eQ'); q.value = qtdOk((parseInt(q.value, 10) || 1) + Number(st.dataset.s)); return; }
  const b = e.target.closest('button');
  if (!b || !b.id) return;
  switch (b.id) {
    case 'shX': fecha(); break;
    case 'shOk': salvarItemSheet(); break;
    case 'shCam': alvoFoto = 'painel'; $('file').click(); break;
    case 'shRm': editando.row.foto_url = ''; $('shPh').innerHTML = thumb(editando.row, 'th'); b.remove(); break;
    case 'shDel': {
      const { tipo, row } = editando;
      if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Confirmar'; return; }
      fecha();
      if (tipo === 'freq') {
        if (await tenta(() => dados.apagarFrequente(row.id)) !== null) { E.freq = E.freq.filter((f) => f.id !== row.id); render(); toast('Frequente apagado.'); }
      } else {
        const x = E.itens.find((y) => y.id === row.id);
        if (x) apagar(x);
      }
      break;
    }
    case 'fOk': finalizar(); break;
    case 'pgOk': salvarPagamento(false); break;
    case 'cpFoto': alvoFoto = 'cupom'; $('file').click(); break;
    case 'cpOk': aplicaCupom(); break;
    case 'dvEnvia': enviarTexto(textoDivisao(), 'Divisão copiada. É só colar no WhatsApp.'); break;
    case 'pgTira': salvarPagamento(true); break;
    case 'pgApagaCartao': {
      const id = editPag && editPag.forma_id;
      if (!id) return;
      if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Toque de novo para tirar o cartão'; return; }
      if (await tenta(() => dados.apagarForma(id)) !== null) {
        E.formas = E.formas.filter((f) => f.id !== id);
        const l = listaAtual();
        if (l && l.forma_id === id) l.forma_id = null;
        fecha(); render(); toast('Cartão tirado de Meus cartões.');
      }
      break;
    }
    case 'uBloq': {
      const x = E.adm.us.find((y) => y.id === b.dataset.u);
      if (!x) return;
      b.disabled = true;
      if (await tenta(() => dados.adminBloquear(x.id, !x.bloqueado)) !== null) {
        x.bloqueado = !x.bloqueado;
        toast(x.bloqueado ? (x.nome || x.email) + ' foi bloqueado.' : (x.nome || x.email) + ' foi desbloqueado.');
        abrirUsuario(x); renderAdmin();
      } else b.disabled = false;
      break;
    }
    case 'uApaga': {
      const x = E.adm.us.find((y) => y.id === b.dataset.u);
      if (!x) return;
      if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Apagar tudo de ' + (x.nome || 'essa pessoa') + '? Toque de novo'; return; }
      b.disabled = true;
      if (await tenta(() => dados.adminApagar(x.id)) !== null) {
        fecha(); E.adm = null; renderAdmin();
        toast('Conta de ' + (x.nome || x.email) + ' apagada.');
      } else b.disabled = false;
      break;
    }
    case 'bSair': fecha(); await tenta(() => dados.sair()); break;
    case 'bSenha': abrirNovaSenha(false); break;
    case 'shConv': {
      const l = listaAtual();
      enviarTexto(`Entre na minha lista "${l.nome}" no ComprasTech:\n1. Abra ${location.origin + location.pathname}\n2. Crie sua conta\n3. Toque no nome da lista, em cima, e use o código ${l.codigo}`, 'Convite copiado.');
      break;
    }
    case 'lDel': {
      const l = listaAtual();
      if (!l) return;
      if (!b.dataset.c) { b.dataset.c = '1'; b.textContent = 'Toque de novo para confirmar'; return; }
      fecha();
      const ok = await tenta(() => (podeGerir(l) ? dados.apagarLista(l.id) : dados.sairDaLista(l.id)));
      if (ok === null) return;
      E.listas = E.listas.filter((x) => x.id !== l.id);
      if (!E.listas.some((x) => !x.alheia)) { const n = await tenta(() => dados.criarLista('Mercado')); if (n) E.listas.push(n); }
      abrirLista((E.listas.find((x) => !x.alheia) || E.listas[0] || {}).id || null);
      toast(podeGerir(l) ? 'Lista apagada.' : 'Você saiu da lista.');
      E.adm = null;
      break;
    }
  }
});
pn.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'fNova') {
    const n = $('nlN').value.trim();
    if (!n) return;
    const l = await tenta(() => dados.criarLista(n));
    if (l) { E.listas.push(l); fecha(); abrirLista(l.id); toast('Lista "' + l.nome + '" criada.'); }
  } else if (f.id === 'fCod') {
    const c = $('nlC').value.trim();
    if (!c) return;
    const id = await tenta(() => dados.entrarComCodigo(c));
    if (!id) return;
    const ls = await tenta(() => dados.listas());
    if (ls) E.listas = ls;
    fecha(); abrirLista(id);
    toast('Você entrou na lista.');
  } else if (f.id === 'fDvExtra') {
    const n = $('dvxN').value.trim(), v = num($('dvxV').value);
    if (!n || !v) { toast('Escreva o item e o valor.'); return; }
    DV.itens.push({ nome: n, valor: v, quem: [], extra: true });
    $('dvxN').value = ''; $('dvxV').value = '';
    desenhaItensDv(); calculaDv();
  } else if (f.id === 'fSenha') {
    const a = $('ns1').value, c = $('ns2').value, msg = $('nsMsg');
    if (a.length < 6) { msg.textContent = 'A senha precisa de pelo menos 6 caracteres.'; return; }
    if (a !== c) { msg.textContent = 'As duas senhas não são iguais.'; return; }
    $('nsOk').disabled = true; msg.textContent = '';
    try { await dados.novaSenha(a); fecha(); toast('Senha nova salva.'); }
    catch (err) { msg.textContent = err.message; $('nsOk').disabled = false; }
  } else if (f.id === 'fRen') {
    const l = listaAtual(), n = $('nlR').value.trim();
    if (!l || !n || n === l.nome) return;
    if (await tenta(() => dados.editarLista(l.id, { nome: n })) !== null) { l.nome = n; fecha(); render(); }
  }
});
pn.addEventListener('input', (e) => {
  if (DV && e.target.id === 'dvTot') { DV.total = num(e.target.value); calculaDv(); }
  if (DV && e.target.id === 'dvN' && e.target.value) mudaPessoas(parseInt(e.target.value, 10));
  if (DV && e.target.dataset.pi !== undefined) { DV.pessoas[+e.target.dataset.pi] = e.target.value.trim() || 'Pessoa ' + (+e.target.dataset.pi + 1); calculaDv(); }
  if (e.target.id === 'eN' && editando && !editando.catManual) $('eC').value = adivinha(e.target.value);
});
pn.addEventListener('change', (e) => {
  if (CP && e.target.dataset.cp !== undefined) { CP.destino[+e.target.dataset.cp] = e.target.value; desenhaConferencia(); return; }
  if (DV && e.target.dataset.pi !== undefined) { desenhaItensDv(); guardaNomes(); }
  if (e.target.id === 'eC' && editando) editando.catManual = true;
  if (e.target.id === 'pgSalvar') $('pgMensalL').classList.toggle('hide', !e.target.checked);
});
$('sh').addEventListener('click', (e) => { if (e.target === $('sh')) fecha(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sh').classList.contains('hide')) fecha(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && E.user && dados.modo !== 'demo') recarregarItens(); });

// Entrar / criar conta
let lgModo = 'entrar';
function modoLogin(m) {
  lgModo = m;
  $('lgE').setAttribute('aria-selected', m !== 'criar');
  $('lgC').setAttribute('aria-selected', m === 'criar');
  $('lgNomeL').classList.toggle('hide', m !== 'criar');
  $('lgSenhaL').classList.toggle('hide', m === 'recuperar');
  $('lgEsq').textContent = m === 'recuperar' ? 'Voltar para entrar' : 'Esqueci minha senha';
  $('lgEsq').classList.toggle('hide', m === 'criar');
  $('lgOk').textContent = m === 'criar' ? 'Criar conta' : m === 'recuperar' ? 'Enviar link para criar nova senha' : 'Entrar';
  $('lgSenha').autocomplete = m === 'criar' ? 'new-password' : 'current-password';
  $('lgMsg').textContent = '';
}
$('lgE').onclick = () => modoLogin('entrar');
$('lgC').onclick = () => modoLogin('criar');
$('lgEsq').onclick = () => modoLogin(lgModo === 'recuperar' ? 'entrar' : 'recuperar');
$('fLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('lgEmail').value.trim(), senha = $('lgSenha').value, nome = $('lgNome').value.trim(), msg = $('lgMsg'), b = $('lgOk');
  if (!/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = 'Digite um e-mail válido.'; return; }
  if (lgModo === 'recuperar') {
    b.disabled = true; msg.textContent = '';
    try {
      await dados.esqueciSenha(email);
      msg.textContent = 'Pronto! Se esse e-mail tiver conta, chega um link em alguns minutos (olhe também no spam). Toque nele para criar a senha nova.';
    } catch (err) { msg.textContent = err.message; }
    finally { b.disabled = false; }
    return;
  }
  if (senha.length < 6) { msg.textContent = 'A senha precisa de pelo menos 6 caracteres.'; return; }
  if (lgModo === 'criar' && !nome) { msg.textContent = 'Digite seu nome.'; return; }
  b.disabled = true; msg.textContent = '';
  try {
    if (lgModo === 'criar') {
      const precisaConfirmar = await dados.cadastrar(email, senha, nome);
      if (precisaConfirmar) { modoLogin('entrar'); msg.textContent = 'Conta criada! Enviamos um link para o seu e-mail. Confirme e depois toque em Entrar.'; }
    } else await dados.entrar(email, senha);
  } catch (err) { msg.textContent = err.message; }
  finally { b.disabled = false; }
});

// ---------- 6. Início ----------
// Os avisos de login podem chegar juntos; tratamos um de cada vez.
let filaSessao = Promise.resolve();
function aoMudarSessao(u) {
  filaSessao = filaSessao.then(() => trataSessao(u)).catch((e) => console.error(e));
  return filaSessao;
}
async function trataSessao(u) {
  const id = u ? u.id : null;
  if (id === ultimoId) return;
  ultimoId = id;
  E.user = u;
  $('boot').classList.add('hide');
  if (!u) {
    if (E.unsub) E.unsub();
    E.unsub = null; E.listas = []; E.itens = []; E.freq = []; E.compras = null; E.listaId = null; E.admin = false; E.adm = null;
    E.formas = []; E.uso = {}; ultimoNivel = {};
    $('vApp').classList.add('hide');
    $('vLogin').classList.remove('hide');
    $('lgDemo').classList.toggle('hide', dados.modo !== 'demo');
    return;
  }
  $('vLogin').classList.add('hide');
  $('vApp').classList.remove('hide');
  E.view = 'lista'; E.compras = null; E.adm = null;
  await tenta(() => dados.garantirListaInicial());
  const [ls, fs, adm, fms, uso] = await Promise.all([
    tenta(() => dados.listas()), tenta(() => dados.frequentes()), dados.souAdmin().catch(() => false),
    dados.formas().catch(() => []), dados.usoDoMes().catch(() => ({})),
  ]);
  E.formas = (fms || []).map((f) => ({ ...f, limite: Number(f.limite) || 0 }));
  E.uso = uso || {};
  E.listas = ls || [];
  E.freq = (fs || []).map(nFreq);
  E.admin = !!adm;
  let atual = null;
  try { atual = localStorage.getItem('compras_lista'); } catch (e) { /* sem armazenamento */ }
  if (!E.listas.some((l) => l.id === atual)) atual = E.listas[0] ? E.listas[0].id : null;
  await abrirLista(atual);
}

(async () => {
  try {
    dados = await criarDados();
  } catch (e) {
    $('boot').innerHTML = '<b>ComprasTech</b><span>Não deu pra conectar. Verifique a internet e recarregue.</span>';
    return;
  }
  dados.aoMudarSessao(aoMudarSessao);
  await aoMudarSessao(await dados.sessao());
  // Quem chega pelo link do e-mail já entra logado; só falta criar a senha nova.
  dados.aoPedirNovaSenha(() => { filaSessao.then(() => abrirNovaSenha(true)); });
  import('https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/+esm')
    .then((m) => { Sortable = m.default || m.Sortable; if (E.view === 'lista') render(); })
    .catch(() => { /* arrastar fica indisponível sem internet */ });
})();
