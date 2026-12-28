// Vai buscar cada fonte. "dias" é o intervalo entre leituras; "mac" são as que o GitHub não consegue ler.
const L = require('./leitura'), { buscar, buscarTodos, esperar } = require('./rede'), { BERUBY } = require('./categorias');

function exigir(conteudo, nome) { if (!conteudo) throw new Error(`${nome} não respondeu`); return conteudo; }
// Se faltarem demasiadas páginas, falha em vez de gravar uma lista incompleta
function exigirQuase(paginas, nome) {
  const ok = paginas.filter(Boolean).length;
  if (ok < paginas.length * 0.9) throw new Error(`${nome}: só ${ok} de ${paginas.length} páginas responderam`);
}
function semRepetidos(lista) {
  const v = new Set();
  return lista.filter(o => o && !v.has(o.id) && v.add(o.id));
}

async function enfermeiros() {
  const base = 'https://www.ordemenfermeiros.pt/plus-enfermeiro-mais-benef%C3%ADcios/benef%C3%ADcios/?page=';
  let todas = [];
  for (let p = 1; p <= 120; p += 6) {
    const paginas = (await buscarTodos([0, 1, 2, 3, 4, 5].map(i => base + (p + i)))).map(h => L.lerEnfermeiros(exigir(h, 'Ordem dos Enfermeiros')));
    todas = todas.concat(...paginas);
    if (paginas.some(l => !l.length)) break;
    await esperar(500);
  }
  return semRepetidos(todas);
}

async function cartaoJovem() {
  const site = 'https://www.cartaojovem.pt';
  const porId = {};
  L.lerCartaoJovemMapa(exigir(await buscar(site + '/Mapa/_GET_Mapa?loginFilter=False'), 'Cartão Jovem')).forEach(o => { porId[o.id] = o; });
  const lista = L.lerCartaoJovemLista(exigir(await buscar(site + '/Vantagens/Destaque'), 'Cartão Jovem'));
  const paginas = await buscarTodos(lista.map(x => `${site}/Vantagens/Parceiro/${x.id}`));
  exigirQuase(paginas, 'Cartão Jovem');
  paginas.forEach((h, i) => {
    const o = h && L.lerCartaoJovemParceiro(h, lista[i].id);
    if (!o) return;
    const m = porId[o.id];
    if (m) { o.local = m.local; if (o.valor === '') Object.assign(o, { valor: m.valor, unidade: m.unidade, ate: m.ate }); }
    porId[o.id] = o;
  });
  return Object.values(porId);
}

async function beruby() {
  // As categorias vêm do menu do site, para apanhar as que forem criadas depois
  const menu = await buscar('https://pt.beruby.com/') || '';
  const cats = new Set(Object.keys(BERUBY).map(c => 'compras-' + c).concat([...menu.matchAll(/href="\/(compras-[a-z-]+)"/g)].map(m => m[1])));
  let todas = [];
  for (const cat of [...cats, 'viagens']) {
    for (let p = 1; p <= 40; p++) {
      const json = exigir(await buscar(`https://pt.beruby.com/${cat}?page=${p}`), 'beruby');
      if (!(JSON.parse(json).widgets || []).length) break;
      todas = todas.concat(L.lerBeruby(json, cat === 'viagens' ? 'Viagens' : BERUBY[cat.slice(8)] || 'Um pouco de tudo'));
      await esperar(1000); // o robots.txt do beruby pede 1 segundo entre pedidos
    }
  }
  return semRepetidos(todas);
}

// O Picodi recusa muitos pedidos seguidos: lê-se 1/7 das lojas por dia e pára-se à primeira recusa.
async function picodi(parte = 0) {
  const lojas = L.lerPicodiLojas(exigir(await buscar('https://www.picodi.com/pt/lojas'), 'Picodi'));
  if (!lojas.length) throw new Error('Picodi: lista de lojas vazia');
  const minhas = lojas.filter((_, i) => i % 7 === parte % 7), lidas = [];
  let todas = [];
  for (let i = 0; i < minhas.length; i += 3) {
    const grupo = minhas.slice(i, i + 3);
    await esperar(1500);
    const paginas = await buscarTodos(grupo.map(l => 'https://www.picodi.com/pt/' + l.slug), 3);
    paginas.forEach((h, j) => {
      if (!h) return;
      lidas.push(grupo[j].slug);
      todas = todas.concat(L.lerPicodiLoja(h, grupo[j].slug, grupo[j].loja));
    });
    if (paginas.every(h => !h)) break;
  }
  if (!lidas.length) throw new Error('Picodi recusou os pedidos');
  return Object.assign(semRepetidos(todas), { lidas, existentes: lojas.map(l => l.slug), completa: lidas.length === minhas.length });
}

async function mbway() {
  const cash = L.lerMbwayCashback(exigir(await buscar('https://www.mbway.pt/mb-way-up/cashback-e-desafios/'), 'MB WAY UP!'));
  const urls = L.lerMbwayPromos(exigir(await buscar('https://www.mbway.pt/promos/'), 'MB WAY UP!'));
  const promos = (await buscarTodos(urls)).map((h, i) => h && L.lerMbwayPromo(h, urls[i]));
  return semRepetidos(cash.concat(promos));
}

// Só o programa de quem usa o cartão; o dos estabelecimentos é outra página.
async function edenred() {
  const base = 'https://www.edenred.pt/programa-descontos-vantagens/', categoria = {};
  let todas = [];
  for (let p = 1; p <= 40; p++) {
    const html = exigir(await buscar(p > 1 ? `${base}page/${p}/` : base), 'Edenred');
    todas = todas.concat(L.lerEdenred(html));
    if (!html.includes(`${base}page/${p + 1}/`)) break;
    await esperar(1000);
  }
  // Os cartões não dizem a categoria: vê-se em que filtro aparecem. Se um filtro falhar, a loja arruma-se pelo nome.
  for (const [filtro, nome] of L.EDENRED) {
    for (let p = 1; p <= 10; p++) {
      await esperar(1000);
      const html = await buscar(`${base}${p > 1 ? `page/${p}/` : ''}?filtro_vantagens=${filtro}`) || '';
      L.lerEdenred(html).forEach(o => { categoria[o.id] = categoria[o.id] || nome; });
      if (html.split('class="benefits-col"').length < 10) break; // 9 por página
    }
  }
  todas.forEach(o => { o.categoria = categoria[o.id] || ''; });
  return semRepetidos(todas);
}

async function happy() {
  return semRepetidos(L.lerHappy(exigir(await buscar('https://www.vodafone.pt/happy.html'), 'Vodafone Happy')));
}

module.exports = {
  'Ordem dos Enfermeiros': { ler: enfermeiros, dias: 7 },
  'Cartão Jovem': { ler: cartaoJovem, dias: 7, mac: true }, // do GitHub a ligação falha quase sempre
  'Picodi': { ler: picodi, dias: 1, partes: 7 },
  'beruby': { ler: beruby, dias: 1 },
  'MB WAY UP!': { ler: mbway, dias: 1 },
  'Vodafone Happy': { ler: happy, dias: 7 },
  'Edenred': { ler: edenred, dias: 7, mac: true } // recusa os servidores do GitHub (403): lê-se em casa, com leitor/no-mac.sh
};
