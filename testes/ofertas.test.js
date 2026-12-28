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
test('a melhor oferta ignora expirados e prefere as da loja toda', () => {
  const l = [o('desconto', 40, { ambito: 'selecionado' }), o('desconto', 30, { validade: '2026-08-31' }), o('app', 1), o('desconto', 10)];
  assert.equal(Motor.melhor(l, hoje).valor, 10);
  assert.equal(Motor.melhor(l.slice(0, 2), hoje).valor, 40);
  assert.equal(Motor.melhor([o('desconto', '')], hoje), null);
});
test('a melhor oferta: % antes de €, e em empate a que não é "até"', () => {
  assert.equal(Motor.melhor([o('desconto', 76, { unidade: '€' }), o('desconto', 5)], hoje).valor, 5);
  assert.ok(!Motor.melhor([o('desconto', 5, { ate: true }), o('desconto', 5)], hoje).ate);
});
test('MB WAY com várias percentagens na mesma loja: só a mais baixa vale na loja toda', () => {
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
test('novobanco: sem ligação própria leva às condições do programa, e nenhuma loja está repetida', () => {
  const l = F.minhas().filter(x => x.fonte === 'novobanco');
  assert.equal(new Set(l.map(x => x.id)).size, l.length);
  for (const x of l) { assert.ok(x.valor > 0 && x.camada === 'cartao' && x.tipo === 'Cashback', x.loja); assert.match(x.link, /^https:\/\/www\.novobanco\.pt\//); }
});
test('as fontes copiadas à mão têm data e ofertas', () => {
  const l = F.minhas();
  for (const [n, dia] of Object.entries(F.lidasAMao())) { assert.match(dia, /^\d{4}-\d\d-\d\d$/); assert.ok(l.some(x => x.fonte === n), n); }
});
test('nada do que é público traz códigos ou ligações de parceiro da Coverflex', () => {
  const p = path.join(__dirname, '../privado/coverflex-completo.json');
  const publico = fs.readFileSync(path.join(__dirname, '../dados/coverflex.json'), 'utf8') + (fs.existsSync(path.join(__dirname, '../site/dados.json')) ? fs.readFileSync(path.join(__dirname, '../site/dados.json'), 'utf8').split('\n').filter(l => l.includes('"cf:')).join('\n') : '');
  assert.doesNotMatch(publico, /[?&](promo|coupon|code|partnershipToken|corporateCode)=|"codigo"/i);
  // Um dos códigos é a própria palavra "Coverflex", igual ao nome da fonte
  if (!fs.existsSync(p)) return; // só existe no computador de quem tem a lista completa
  for (const o of JSON.parse(fs.readFileSync(p))) if (o.promo_code && o.promo_code !== 'Coverflex') assert.ok(!publico.includes('"' + o.promo_code + '"'), o.partner_name);
});
test('parcerias EDP e Galp: só a da fatura EDP é uma percentagem geral', () => {
  const l = F.parcerias();
  assert.equal(new Set(l.map(x => x.id)).size, l.length);
  assert.deepEqual(l.filter(x => x.unidade === '%' && x.ambito === 'geral').map(x => [x.loja, x.valor, x.maximo, x.ate]), [['EDP', 10, 10, true]]);
  for (const x of l) { assert.match(x.link, /^https:\/\/www\.(edp|galp|pingodoce)\./); }
});
test('museus: são 37, e os fechados não aparecem como grátis', () => {
  const l = F.museus(), f = l.filter(x => x.tipo === 'Fechado');
  assert.equal(new Set(l.map(x => x.chave)).size, 37);
  const s = l.filter(x => x.imagem && !x.credito), c = l.filter(x => x.credito);
  assert.ok(s.length && s.every(x => /&url=https?:\/\/[a-z0-9.-]+\.pt$/.test(x.imagem)));
  assert.ok(l.every(x => ['', 'escuro', 'foto'].includes(x.fundo) && (!x.fundo || x.imagem) && (x.fundo === 'foto') === !!x.credito));
  assert.ok(c.length && c.every(x => x.credito.autor && /^https:\/\/thumb\.wikimedia\.org\//.test(x.imagem) &&
    /^https:\/\/commons\.wikimedia\.org\/wiki\/File:.+\.jpe?g$/i.test(x.credito.link) && /^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/\d\.0\/$/.test(x.credito.licencaLink)));
  assert.ok(fs.readFileSync(path.join(__dirname, '../site/index.html'), 'utf8').match(/img-src ([^;]+)/)[1].split(' ').includes('https://thumb.wikimedia.org'));
  assert.ok(f.length && f.every(x => x.valor === '' && /^Fechado/.test(x.titulo)));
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
test('logótipos: cada fonte dá um endereço completo, num site que a página deixa abrir', () => {
  const i = [
    L.lerEnfermeiros('<div id="block-benefit"><a href="/x/conteudos/alabote/"><img src="/media/1/listagem.png?anchor=center&amp;mode=crop&amp;rnd=1" alt=""></a><p class="listing-heading">Alabote</p>')[0],
    L.lerCartaoJovemParceiro('<img src="/Imagem/Visualizar/28" class="background-categoria" /><img src="/Imagem/Visualizar/634" alt="Logótipo 5&#224;sec" /><h1 class="parceiro-nome">5&#224;sec</h1>', '1'),
    L.lerBeruby('{"widgets":[{"id":1,"name":"Condor","payment":"1,40%","image_path":"/logos/pt/1/1/logo_square_crop_60.png"}]}', '')[0],
    L.lerPicodiLoja('<meta property="og:image" content="https://cdn.picodi.com/pt/shop/original/anuncio.png"><img class="hero-shop__img img--responsive"\n src="https://cdn.picodi.com/pt/shop/thumb_200/x.png" alt="X"><li class="of of--row type-code" data-offer-id="1"><h3 class="of__title">10%</h3>', 'x', 'X')[0],
    L.lerMbwayCashback('<div class="iwt-icon"> <img src="https://endpoint-mbway.azureedge.net/a.png" alt="" /> </div><div class="iwt-text"> A </div><p>2% cashback</p>')[0],
    L.lerMbwayPromo('<img class="logo" src="https://endpoint-mbway.azureedge.net/mbway.png"><img src="https://endpoint-mbway.azureedge.net/b.png" /><a>Ir para Samsung</a>', 'https://www.mbway.pt/promocoes/5-samsung/'),
    L.lerHappy('<li id="compras-0" class="js-carousel-slide"><img data-srcset="/content/n.png/cq5dam.web.1920.1000.png" title="Nike"/></li>')[0],
    L.lerEdenred('<div class="benefits-col"><img src="https://www.edenred.pt/v.jpg" alt="V" srcset="https://www.edenred.pt/v.jpg 451w, https://www.edenred.pt/v-200x67.jpg 200w" /><div class="beneficts-title">10%</div>')[0]
  ].map(x => x.imagem);
  assert.deepEqual(i, ['https://www.ordemenfermeiros.pt/media/1/listagem.png?mode=max&width=120&height=120', 'https://www.cartaojovem.pt/Imagem/Visualizar/634',
    'https://pt.beruby.com/logos/pt/1/1/logo_square_crop_100.png', 'https://cdn.picodi.com/pt/shop/thumb_200/x.png', 'https://endpoint-mbway.azureedge.net/a.png',
    'https://endpoint-mbway.azureedge.net/b.png', 'https://www.vodafone.pt/content/n.png/cq5dam.web.320.1000.png', 'https://www.edenred.pt/v-200x67.jpg']);
  const csp = fs.readFileSync(path.join(__dirname, '../site/index.html'), 'utf8').match(/img-src ([^;]+)/)[1].split(' ');
  for (const u of i) assert.ok(csp.includes(new URL(u).origin), u);
});
test('Cartão Jovem: a página do parceiro traz as condições', () => {
  const b = (t, x) => `<span>${t}</span><div class="content-wrapper"><p>${x}</p></div>`;
  const p = c => L.lerCartaoJovemParceiro('<h1 class="parceiro-nome">Loja X</h1><h3 class="vantagem-desconto">10%</h3>' +
    b('Descri&#231;&#227;o', '10% em compras') + b('Condi&#231;&#245;es', c), '7');
  const o = p('N&#227;o acumul&#225;vel com saldos');
  assert.deepEqual([o.titulo, o.notas, o.valor], ['10% em compras', 'Não acumulável com saldos', 10]);
  const n = p('palavra '.repeat(80)).notas; // comprido: corta numa palavra inteira
  assert.ok(n.length <= 401 && n.endsWith('palavra…'), n);
});
test('logótipos: o ícone do site da loja, só para as que estão em sites.json', () => {
  const txt = 'loja;fonte;tipo;desconto\nPó de Talco;novobanco;Cashback;5\nSem Site;novobanco;Cashback;5\n', [a, b] = F.minhas(txt, { podetalco: 'podetalco.com' });
  assert.match(a.imagem, /&url=http:\/\/podetalco\.com$/); assert.equal(b.imagem, '');
  assert.match(F.coverflex([{ id: 'x', loja: 'Pó de Talco', valor: 5, unidade: '%' }], { podetalco: 'podetalco.com' })[0].imagem, /podetalco\.com$/);
  assert.ok(fs.readFileSync(path.join(__dirname, '../site/index.html'), 'utf8').match(/img-src ([^;]+)/)[1].split(' ').includes(new URL(a.imagem).origin));
  const nomes = new Set([...F.minhas(), ...F.coverflex(), ...F.continente(), ...F.parcerias()].map(x => x.chave));
  const csp = fs.readFileSync(path.join(__dirname, '../site/index.html'), 'utf8').match(/img-src ([^;]+)/)[1].split(' ');
  for (const [k, v] of Object.entries(F.sites())) {
    const s = v.site || v;
    assert.ok(nomes.has(k), k); assert.ok(typeof v === 'string' || v.fundo === 'escuro', k);
    if (/^https:\/\/[^/]+\/./.test(s)) assert.ok(csp.includes(new URL(s).origin), s);
    else assert.match(s, /^(https:\/\/)?[a-z0-9.-]+\.[a-z]+$/);
  }
  const [c] = F.minhas(txt, { podetalco: { site: 'https://podetalco.com/logo.png', fundo: 'escuro' } });
  assert.deepEqual([c.imagem, c.fundo, b.fundo], ['https://podetalco.com/logo.png', 'escuro', '']);
});
test('logótipos: o sites-lidas.json só serve as lojas que nenhuma fonte ilustra', () => {
  const o = (fonte, loja, imagem) => L.oferta({ id: fonte + loja, fonte, loja, imagem });
  const l = [o('A', 'Com', 'https://x.pt/a.png'), o('B', 'Com'), o('A', 'Sem'), o('A', 'Outra')];
  F.completarLogotipos(l, { com: 'com.pt', sem: 'sem.pt' });
  assert.deepEqual(l.map(x => x.imagem.split('&url=').pop()), ['https://x.pt/a.png', '', 'http://sem.pt', '']);
  const csp = fs.readFileSync(path.join(__dirname, '../site/index.html'), 'utf8').match(/img-src ([^;]+)/)[1].split(' ');
  for (const loja of Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, '../dados/sites-lidas.json'), 'utf8')))) {
    const x = [o('A', loja)]; F.completarLogotipos(x); assert.ok(csp.includes(new URL(x[0].imagem).origin), loja);
  }
});
test('logótipos: sem imagem, ou com um endereço que não é https, fica vazio', () => {
  const b = p => L.lerBeruby(JSON.stringify({ widgets: [{ id: 1, name: 'A', payment: '1%', image_path: p }] }), '')[0].imagem;
  assert.deepEqual([b(undefined), b('javascript:alert(1)'), b('http://x.pt/a.png')], ['', '', '']);
});
