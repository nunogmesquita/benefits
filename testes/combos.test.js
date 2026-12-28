const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const Motor = require('../site/motor.js'), L = require('../leitor/leitura'), F = require('../leitor/fixas');
const d = t => L.lerDesconto(t);
test('lê as formas de desconto que aparecem nos sites', () => {
  assert.deepEqual(d('10%'), { valor: 10, unidade: '%', ate: false });
  assert.deepEqual(d('at\u00e9 5,60%'), { valor: 5.6, unidade: '%', ate: true });
  assert.deepEqual(d('Até 20 cênt./litro'), { valor: 0.2, unidade: '€/L', ate: true });
  assert.deepEqual(d('Até 10 cêntimos por litro'), { valor: 0.1, unidade: '€/L', ate: true });
  assert.deepEqual(d('5,00€'), { valor: 5, unidade: '€', ate: false });
  assert.deepEqual(d('10% a 20%'), { valor: 20, unidade: '%', ate: true });
  assert.deepEqual(d('Condições OE'), { valor: '', unidade: '', ate: false });
});
const o = (camada, valor, x) => Object.assign({ chave: 'x', camada, valor, unidade: '%', fonte: camada, ambito: 'geral', onde: '' }, x);
const hoje = '2026-12-25';

test('junta grafias diferentes da mesma loja', () => {
  for (const [a, b] of [['Rádio Popular', 'radio-popular'], ['SharkCoders', 'Sharkcoders'], ['PcComponentes', 'PC Componentes'], ['Optivisão', 'optivisao']])
    assert.equal(L.chaveLoja(a), L.chaveLoja(b));
  assert.notEqual(L.chaveLoja('Hertz'), L.chaveLoja('Hertz Ride'));
});
test('exemplo dado: 100€, 10% + 2,8% de cashback = 87,48€', () => {
  const r = Motor.calcular([o('portal', 2.8), o('desconto', 10)], 100);
  assert.equal(r.final.toFixed(2), '87.48');
});
test('dois cashbacks contam sobre o que se paga, não um sobre o outro', () => {
  assert.equal(Motor.calcular([o('app', 5), o('cartao', 5)], 100).final.toFixed(2), '90.00');
});
test('não junta dois portais, nem online com loja', () => {
  assert.equal(Motor.par(o('portal', 1), o('portal', 2)).r, 'nao');
  assert.equal(Motor.par(o('portal', 1, { onde: 'online' }), o('app', 2, { onde: 'loja' })).r, 'nao');
});
test('código de fora com portal é incerto; código do Picodi com Picodi é sim', () => {
  assert.equal(Motor.par(o('portal', 1, { fonte: 'beruby' }), o('desconto', 2, { fonte: 'Coverflex' })).r, 'incerto');
  assert.equal(Motor.par(o('portal', 1, { fonte: 'Picodi' }), o('desconto', 2, { fonte: 'Picodi' })).r, 'sim');
});
test('o que testaste manda', () => {
  const t = [{ chave: 'x', a: 'Coverflex', b: 'beruby', ok: true }], a = o('portal', 1, { fonte: 'beruby' }), b = o('desconto', 2, { fonte: 'Coverflex' });
  assert.equal(Motor.par(a, b, t).r, 'sim');
  t.push({ chave: 'x', a: 'beruby', b: 'Coverflex', ok: false });
  assert.equal(Motor.par(a, b, t).r, 'nao');
});
test('o melhor combo ignora expirados e ofertas só para alguns artigos', () => {
  const l = [o('desconto', 40, { ambito: 'selecionado' }), o('desconto', 30, { validade: '2026-08-31' }), o('desconto', 10), o('app', 1)];
  const m = Motor.melhor(l, { hoje });
  assert.equal(m.poupa.toFixed(1), '10.9');
});
test('por omissão não sugere combos incertos', () => {
  const l = [o('desconto', 10, { fonte: 'Coverflex' }), o('portal', 4, { fonte: 'beruby' })];
  assert.equal(Motor.melhor(l, { hoje }).lista.length, 1);
  assert.equal(Motor.melhor(l, { hoje, aceitar: 'incerto' }).lista.length, 2);
});
test('MB WAY com várias percentagens na mesma loja: só a mais baixa entra na conta', () => {
  const b = p => `<div class="iwt-text"> Paez </div><p>${p}% cashback<br /> Ao pagares com serviço MB WAY nas lojas físicas</p>`;
  assert.deepEqual([...L.lerMbwayCashback(b(20) + b(10) + b(5))].map(x => [x.valor, x.ambito, x.onde].join()), ['20,selecionado,loja', '10,selecionado,loja', '5,geral,loja']);
});
test('Coverflex: 74 ofertas, em euros e não em cêntimos', () => {
  const l = F.coverflex(), v = n => l.find(x => x.loja === n);
  assert.equal(l.length, 74);
  assert.equal(v('ISTO.').valor, 20); assert.equal(v('Fitness Up').valor, 7);
  assert.equal(v('Code for All').titulo, 'Condições especiais'); assert.equal(v('adidas').ambito, 'selecionado');
});
test('novobanco escrito à mão entra como cartão, com o aviso', () => {
  const [m] = F.minhas('loja;fonte;tipo;desconto;onde;validade;link;notas\nWorten;novobanco;Cashback;5;Ambos;31/12/2026;;"a; b"\n');
  assert.deepEqual([m.camada, m.valor, m.validade, m.onde], ['cartao', 5, '2026-12-31', '']); assert.match(m.notas, /antes de pagar\. a; b/);
});
test('nada do que é público traz códigos ou ligações de parceiro da Coverflex', () => {
  const p = path.join(__dirname, '../privado/coverflex-completo.json');
  const publico = fs.readFileSync(path.join(__dirname, '../dados/coverflex.json'), 'utf8') + (fs.existsSync(path.join(__dirname, '../site/dados.json')) ? fs.readFileSync(path.join(__dirname, '../site/dados.json'), 'utf8').split('\n').filter(l => l.includes('"cf:')).join('\n') : '');
  assert.doesNotMatch(publico, /[?&](promo|coupon|code|partnershipToken|corporateCode)=|"codigo"/i);
  // Um dos códigos é a própria palavra "Coverflex", igual ao nome da fonte
  if (!fs.existsSync(p)) return; // só existe no computador de quem tem a lista completa
  for (const o of JSON.parse(fs.readFileSync(p))) if (o.promo_code && o.promo_code !== 'Coverflex') assert.ok(!publico.includes('"' + o.promo_code + '"'), o.partner_name);
});
test('uma oferta com máximo nunca passa dele', () => {
  const edp = o('parceria', 10, { maximo: 10 });
  assert.equal(Motor.calcular([edp], 50).volta, 5); assert.equal(Motor.calcular([edp], 300).volta, 10);
});
test('parcerias EDP e Galp: só a da fatura EDP entra sozinha na conta', () => {
  const l = F.parcerias();
  assert.equal(new Set(l.map(x => x.id)).size, l.length);
  assert.deepEqual(l.filter(x => x.unidade === '%' && x.ambito === 'geral').map(x => [x.loja, x.valor, x.maximo, x.ate]), [['EDP', 10, 10, true]]);
  for (const x of l) { assert.ok(Motor.CAMADAS.includes(x.camada), x.id); assert.match(x.link, /^https:\/\/www\.(edp|galp|pingodoce)\./); }
});
test('museus: são 37, e os fechados não aparecem como grátis', () => {
  const l = F.museus(), f = l.filter(x => x.tipo === 'Fechado');
  assert.equal(new Set(l.map(x => x.chave)).size, 37);
  assert.ok(f.length && f.every(x => x.valor === '' && /^Fechado/.test(x.titulo)));
  assert.equal(Motor.calcular([l.find(x => x.tipo === 'Grátis')], 15).final, 0);
});
test('Vodafone Happy: lê os parceiros e salta os passos da app', () => {
  const b = (id, t) => `<li id="${id}" class="js-carousel-slide carousel__slide" data-slide="0"><picture><img alt="x" title="${t}" class="a"/></picture></li>`;
  assert.deepEqual(L.lerHappy(b('compras-0', 'Nike') + b('viagens_-1', 'Vila Galé') + b('carousel-0', 'Passo 1')).map(x => [x.loja, x.categoria, x.valor]), [['Nike', '', ''], ['Vila Galé', 'Viagens', '']]);
});
test('Edenred: nome, condições, ofertas suspensas e categoria vazia', () => {
  const c = (alt, titulo, corpo, img = 'x.png') => `<div class="benefits-col"><img src="https://www.edenred.pt/wp-content/uploads/${img}" alt="${alt}" /><div class="beneficts-title">${titulo}</div><div class="beneficts-body"><div class="text-small"><p>${corpo}</p></div></div></div>`;
  const l = L.lerEdenred([
    c('111 Vinhos', '10% de desconto', '10% de desconto na loja online e também no Wine Bar'),
    c('', '15% de desconto', 'a <strong>adidas</strong>&nbsp;é <strong>usufrua de 15% de desconto</strong> na loja online da adidas'),
    c('', 'Desconto de até 10 cênt./litro', '<strong>desconto de até 10 cênt./litro</strong> em combustível na <strong>Repsol</strong>: saldo na App My Repsol'),
    c('Treine no VivaGym, escolha o plano certo para si, com descontos.', 'Até 5€/mês', 'Treine', 'vivagym.jpg'),
    c('Opto SIC', '50% na primeira mensalidade', 'Esta vantagem regressa em breve.'),
    c('Ayvens', '150€ em Cartão Combustível', 'Ao efetuar o renting do seu automóvel'),
    c('Nutrium Care', 'Consultas desde 9,99€', 'consultas'),
    c('Rituals', '15% de desconto', 'compras de valor igual ou superior a 25€')].join(''));
  assert.deepEqual(l.map(x => [x.loja, x.valor + x.unidade, x.onde, x.ambito].join()), ['111 Vinhos,10%,,geral', 'adidas,15%,online,geral', 'Repsol,0.1€/L,,geral',
    'vivagym,5€,,geral', 'Ayvens,,,selecionado', 'Nutrium Care,,,geral', 'Rituals,15%,,geral']);
  assert.match(l[6].notas, /acima de 25 €/); assert.ok(l.every(x => !x.codigo && x.camada === 'desconto'));
});
