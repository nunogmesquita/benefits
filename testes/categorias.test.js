const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { agrupar, ORDEM, BERUBY } = require('../leitor/categorias'), { oferta, chaveLoja } = require('../leitor/leitura');
const o = (fonte, loja, categoria) => oferta({ id: fonte + loja, fonte, loja, categoria, camada: 'desconto' });
const onde = (g, loja) => Object.keys(g).find(c => g[c].includes(chaveLoja(loja)));

test('cada loja fica numa só categoria, com a ordem certa de quem manda', () => {
  const g = agrupar([o('beruby', 'Zara', 'Moda'), o('Ordem dos Enfermeiros', 'Zara', 'HOTEL'), o('Ordem dos Enfermeiros', 'Solar X', 'TURISMO RURAL'),
    o('Ordem dos Enfermeiros', 'Vet Y', 'CLÍNICA VETERINÁRIA'), o('MB WAY UP!', 'Pizzaria Z', ''), o('MB WAY UP!', 'Qwerty', ''), o('beruby', 'Trocada', 'Casa')], { Moda: ['Trocada'] });
  assert.deepEqual(['Zara', 'Solar X', 'Vet Y', 'Pizzaria Z', 'Qwerty', 'Trocada'].map(l => onde(g, l)), ['Moda', 'Viagens', 'Animais', 'Comer e beber', 'Outras', 'Moda']);
  assert.equal(Object.values(g).flat().length, 6);
});
test('uma categoria mal escrita na lista à mão dá erro', () => assert.throws(() => agrupar([], { Modas: ['x'] }), /desconhecida/));
test('lista à mão: categorias existem e nenhuma loja aparece em duas', () => {
  const mao = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados/categorias.json')));
  for (const c of [...Object.keys(mao), ...Object.values(BERUBY)]) assert.ok(ORDEM.includes(c), c);
  const k = Object.values(mao).flat().map(chaveLoja);
  assert.deepEqual(k.filter((x, i) => k.indexOf(x) !== i), []);
});
test('os dados publicados têm todas as lojas arrumadas', () => {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/dados.json')));
  const k = Object.values(d.categorias).flat();
  assert.equal(k.length, new Set(k).size); assert.equal(k.length, new Set(d.ofertas.map(x => x.chave)).size);
  assert.ok((d.categorias.Outras || []).length < k.length * 0.1);
});
test('Picodi: se o título diz "Até", o desconto é um máximo', () => {
  const { lerPicodiLoja } = require('../leitor/leitura');
  const b = t => `<li class="of of--row type-code" data-offer-id="1"><span class="discount__value">40%</span><h3 class="of__title">${t}</h3>`;
  assert.equal(lerPicodiLoja(b('Até 40% em todo o site'), 'x', 'X')[0].ate, true);
  assert.ok(!lerPicodiLoja(b('40% em todo o site'), 'x', 'X')[0].ate);
});
