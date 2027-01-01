// Listas que não se leem sozinhas: ficheiros em dados/.
const fs = require('fs'), path = require('path'), L = require('./leitura');
const DADOS = path.join(__dirname, '..', 'dados');
const json = f => JSON.parse(fs.readFileSync(path.join(DADOS, f), 'utf8'));

/** Ícone do site da loja, para as que nenhuma fonte dá logótipo. O serviço é o do Google, que já serve as letras da página. */
const icone = site => 'https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=' + (/^https:/.test(site) ? site : 'http://' + site);
const sites = (lista = json('sites.json')) => Object.fromEntries(Object.entries(lista).map(([n, s]) => [L.chaveLoja(n), s]));
/** O endereço de um site dá o ícone; o de uma imagem (https://site/imagem.png) usa-se tal e qual. */
function logotipo(loja, site) {
  const s = site[L.chaveLoja(loja)] || '', u = s.site || s;
  return { imagem: /^https:\/\/[^/]+\/./.test(u) ? u : u && icone(u), fundo: s.fundo };
}

/** Para as lojas das fontes lidas que vêm sem logótipo em todas elas (sites-lidas.json). */
function completarLogotipos(ofertas, site = sites(json('sites-lidas.json'))) {
  const com = new Set(ofertas.filter(o => o.imagem).map(o => o.chave));
  ofertas.forEach(o => { if (!com.has(o.chave)) Object.assign(o, logotipo(o.loja, site)); });
}
/** Lista de cashback copiada do Picodi com a sessão iniciada, tal como o site a dá. */
function picodi(lista = json('picodi.json').shops) {
  return lista.map(s => {
    const valor = s.cashbackDesc.replace(/\s*EUR\b/, '€');
    return L.oferta({
      id: 'pc:' + s.urlName + ':cashback', fonte: 'Picodi', loja: s.name, camada: 'portal', tipo: 'Cashback',
      desconto: L.lerDesconto(valor), titulo: 'Cashback ' + valor, link: 'https://www.picodi.com/pt/' + s.urlName, onde: 'online',
      notas: 'Entra na loja a partir do Picodi, com a sessão iniciada', imagem: s.logo
    });
  });
}
function coverflex(lista = json('coverflex.json'), site = sites()) {
  return lista.map(c => L.oferta({
    id: 'cf:' + c.id, fonte: 'Coverflex', loja: c.loja, camada: 'desconto', tipo: 'Desconto de membro',
    desconto: c.valor > 0 ? { valor: c.valor, unidade: c.unidade, ate: !!c.ate } : {},
    titulo: c.valor > 0 ? `${c.ate ? 'Até ' : ''}${String(c.valor).replace('.', ',')}${c.unidade} de desconto` : 'Condições especiais',
    link: c.site, categoria: c.categoria, ambito: c.outlet ? 'selecionado' : 'geral',
    notas: (c.outlet ? 'Só no outlet. ' : '') + 'Código e condições na app Coverflex',
    ...logotipo(c.loja, site)
  }));
}
function continente(lista = json('continente.json'), site = sites()) {
  return lista.map(n => L.oferta({
    id: 'cc:' + L.chaveLoja(n), fonte: 'Cartão Continente', loja: n, camada: 'fidelizacao', tipo: 'Marca associada',
    titulo: 'Vê o desconto de hoje no Cartão Continente', link: 'https://cartaocontinente.pt/Parceiros.aspx', ...logotipo(n, site)
  }));
}
/** Vantagens dos clientes EDP e Galp. A camada "parceria" é dinheiro que volta depois, em saldo ou na fatura. */
function parcerias(lista = json('parcerias.json'), site = sites()) {
  return lista.map(p => L.oferta({ camada: 'parceria', ...p, id: 'pa:' + p.id,
    desconto: p.valor ? { valor: p.valor, unidade: p.unidade, ate: p.ate } : {}, ...logotipo(p.loja, site) }));
}
/** Fotografia do Wikimedia Commons. As licenças CC pedem o autor, a página da fotografia e a da licença. */
const credito = f => ({ autor: f.autor, licenca: f.licenca, link: 'https://commons.wikimedia.org/wiki/File:' + f.url.split('/').slice(-2)[0],
  licencaLink: 'https://creativecommons.org/licenses/' + f.licenca.toLowerCase().replace(/^cc /, '').replace(' ', '/') + '/' });
/** Acesso 52: 52 dias grátis por ano, a contar para todos os museus juntos. */
function museus(lista = json('museus.json')) {
  return lista.map(m => L.oferta({
    id: 'mu:' + L.chaveLoja(m.nome), fonte: 'Museus grátis', loja: m.nome, local: m.local, camada: 'desconto', categoria: 'Museu', onde: 'loja',
    tipo: m.fechado ? 'Fechado' : 'Grátis', desconto: m.fechado ? {} : { valor: 100, unidade: '%' },
    titulo: m.fechado ? 'Fechado para obras' + (/\d/.test(m.fechado) ? ' desde ' + m.fechado : '') : 'Entrada grátis, 52 dias por ano',
    link: 'https://www.gov.pt/noticias/museus-monumentos-e-palacios-com-entrada-gratis-52-dias-por-ano',
    notas: [m.nota, m.fechado ? 'Confirma se já reabriu antes de ir.' : 'Leva o Cartão de Cidadão e o NIF. Os 52 dias contam para todos os museus da lista.'].filter(Boolean).join(' '),
    // "escuro" quando o logótipo é branco; sem logótipo, uma fotografia do edifício
    imagem: m.site ? icone(m.site) : m.foto ? m.foto.url : '', fundo: m.foto ? 'foto' : m.fundo, credito: m.foto && credito(m.foto)
  }));
}

function lerCsv(txt) {
  return txt.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#')).map(l => {
    const c = []; let a = '', dentro = false;
    for (let i = 0; i < l.length; i++) {
      if (l[i] === '"') { if (dentro && l[i + 1] === '"') { a += '"'; i++; } else dentro = !dentro; }
      else if (l[i] === ';' && !dentro) { c.push(a.trim()); a = ''; } else a += l[i];
    }
    return c.concat(a.trim());
  });
}
// As campanhas do novobanco só se veem na app; sem ligação própria, fica a das condições do programa.
const CONDICOES_NB = 'https://www.novobanco.pt/content/dam/novobancopublicsites/docs/pdfs/contas-produto/termos_condicoes_cashback.pdf.coredownload.inline.pdf';
// loja;fonte;tipo;desconto;onde;validade;link;notas
function minhas(txt = fs.readFileSync(path.join(DADOS, 'minhas.csv'), 'utf8'), site = sites()) {
  return lerCsv(txt).slice(1).filter(l => l[0]).map(([loja, fonte = 'Outro', tipo = '', valor = '', onde = '', validade = '', link = '', notas = '']) => {
    const cash = /cash/i.test(tipo), nb = /novo\s*banco/i.test(fonte);
    const desconto = /^\d+([.,]\d+)?$/.test(valor) ? valor + '%' : valor;
    return L.oferta({
      id: 'eu:' + L.chaveLoja(loja) + ':' + L.chaveLoja(fonte + tipo + valor), fonte, loja,
      camada: nb ? 'cartao' : /continente/i.test(fonte) ? 'fidelizacao' : cash ? (/mb\s*way/i.test(fonte) ? 'app' : 'cartao') : 'desconto',
      tipo: cash ? 'Cashback' : 'Desconto', desconto: L.lerDesconto(desconto), titulo: (cash ? 'Cashback ' : '') + desconto,
      onde: /online/i.test(onde) ? 'online' : /loja/i.test(onde) ? 'loja' : '', validade: L.dataIso(validade) || validade, link: link || (nb ? CONDICOES_NB : ''),
      notas: [nb ? 'Abre a campanha na app do novobanco antes de pagar.' : '', notas].filter(Boolean).join(' '),
      ...logotipo(loja, site)
    });
  });
}
function nomesIguais(pares = json('nomes-iguais.json')) {
  return Object.fromEntries(pares.map(([a, b]) => [L.chaveLoja(a), L.chaveLoja(b)]));
}
const categorias = () => json('categorias.json');
/** Dia em que se copiou à mão cada fonte que só se vê numa app. */
const lidasAMao = () => json('lidas-a-mao.json');
module.exports = { picodi, coverflex, continente, parcerias, museus, minhas, sites, completarLogotipos, nomesIguais, categorias, lidasAMao, lerCsv };
