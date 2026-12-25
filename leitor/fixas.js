// Listas que não se leem sozinhas: ficheiros em dados/.
const fs = require('fs'), path = require('path'), L = require('./leitura');
const DADOS = path.join(__dirname, '..', 'dados');
const json = f => JSON.parse(fs.readFileSync(path.join(DADOS, f), 'utf8'));

function coverflex(lista = json('coverflex.json')) {
  return lista.map(c => L.oferta({
    id: 'cf:' + c.id, fonte: 'Coverflex', loja: c.loja, camada: 'desconto', tipo: 'Desconto de membro',
    desconto: c.valor > 0 ? { valor: c.valor, unidade: c.unidade, ate: !!c.ate } : {},
    titulo: c.valor > 0 ? `${c.ate ? 'Até ' : ''}${String(c.valor).replace('.', ',')}${c.unidade} de desconto` : 'Condições especiais',
    link: c.site, categoria: c.categoria, ambito: c.outlet ? 'selecionado' : 'geral',
    notas: (c.outlet ? 'Só no outlet. ' : '') + 'Código e condições na app Coverflex'
  }));
}
function continente(lista = json('continente.json')) {
  return lista.map(n => L.oferta({
    id: 'cc:' + L.chaveLoja(n), fonte: 'Cartão Continente', loja: n, camada: 'fidelizacao', tipo: 'Marca associada',
    titulo: 'Vê o desconto de hoje no Cartão Continente', link: 'https://cartaocontinente.pt/Parceiros.aspx'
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
// loja;fonte;tipo;desconto;onde;validade;link;notas
function minhas(txt = fs.readFileSync(path.join(DADOS, 'minhas.csv'), 'utf8')) {
  return lerCsv(txt).slice(1).filter(l => l[0]).map(([loja, fonte = 'Outro', tipo = '', valor = '', onde = '', validade = '', link = '', notas = '']) => {
    const cash = /cash/i.test(tipo), nb = /novo\s*banco/i.test(fonte);
    const desconto = /^\d+([.,]\d+)?$/.test(valor) ? valor + '%' : valor;
    return L.oferta({
      id: 'eu:' + L.chaveLoja(loja) + ':' + L.chaveLoja(fonte + tipo + valor), fonte, loja,
      camada: nb ? 'cartao' : /continente/i.test(fonte) ? 'fidelizacao' : cash ? (/mb\s*way/i.test(fonte) ? 'app' : 'cartao') : 'desconto',
      tipo: cash ? 'Cashback' : 'Desconto', desconto: L.lerDesconto(desconto), titulo: (cash ? 'Cashback ' : '') + desconto,
      onde: /online/i.test(onde) ? 'online' : /loja/i.test(onde) ? 'loja' : '', validade: L.dataIso(validade) || validade, link,
      notas: [nb ? 'Abre a campanha na app do novobanco antes de pagar.' : '', notas].filter(Boolean).join(' ')
    });
  });
}
function nomesIguais(pares = json('nomes-iguais.json')) {
  return Object.fromEntries(pares.map(([a, b]) => [L.chaveLoja(a), L.chaveLoja(b)]));
}
const categorias = () => json('categorias.json');
module.exports = { coverflex, continente, minhas, nomesIguais, categorias, lerCsv };
