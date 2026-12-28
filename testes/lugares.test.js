const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const G = require('../leitor/lugares.js');

const linhaOsm = o => ['node', '1', o.lat, o.lon, o.name || '', o.brand || '', '', '', '', o.shop || '', o.amenity || '', '', '', '', '', '', '', '', o.rua || '', o.porta || '', o.cp || '', o.terra || '', ''].join('\t');
const osm = (...l) => G.lerOsm('cabeçalho\n' + l.map(linhaOsm).join('\n'));

test('página da Ordem: coordenadas e morada, sem telefones nem e-mail', () => {
  const h = '<script>latAndLongList.push("38.70;-9.41"); latAndLongList.push("0;0");</script><div id="contactsTextArea"><p>MORADA</p><p>Rua de Santa Teresa, 65<br/>2750-118 Cascais</p><p>TELEFONE<br>210 144 157</p><p>LOJA 2</p><p>Rua Nova, 3<br>1000 - 001 Lisboa</p></div><div class="social-icons">';
  assert.deepEqual(G.lerLugaresOE(h), { co: [{ lat: 38.7, lon: -9.41 }], moradas: ['Rua de Santa Teresa, 65, 2750-118 Cascais', 'LOJA 2, Rua Nova, 3, 1000-001 Lisboa'] });
});

test('coordenadas fora de Portugal não passam', () => {
  assert.ok(G.emPortugal({ lat: 38.7, lon: -9.1 }) && G.emPortugal({ lat: 32.65, lon: -16.9 }) && G.emPortugal({ lat: 37.74, lon: -25.67 }));
  assert.ok(!G.emPortugal({ lat: 0, lon: 0 }) && !G.emPortugal({ lat: 387641818, lon: -9 }) && !G.emPortugal({ lat: 40.4, lon: -3.7 }));
});

test('OpenStreetMap: nome ou marca iguais, só no tipo de sítio certo', () => {
  const l = osm({ lat: 38.7, lon: -9.1, name: 'Wells Colombo', brand: 'Wells', shop: 'chemist', rua: 'Av. Lusíada', porta: '1', cp: '1500-392', terra: 'Lisboa' },
    { lat: 41.1, lon: -8.6, name: 'Salsa', amenity: 'restaurant' }, { lat: 41.2, lon: -8.6, name: 'Salsa', shop: 'clothes' }, { lat: 41.3, lon: -8.6, name: 'EDP', amenity: 'charging_station' },
    { lat: 38.8, lon: -9.2, name: 'Continente Bom Dia Guia', shop: 'supermarket' });
  const r = G.procurarOsm(l, [{ chave: 'wells', cat: 'Saúde e beleza' }, { chave: 'salsa', cat: 'Moda' }, { chave: 'edp', cat: 'Casa' }, { chave: 'continente', cat: 'Comer e beber' }],
    { sem: ['edp'], comeca: { continente: ['continente bom dia'] }, tipos: {} });
  assert.deepEqual(Object.keys(r).sort(), ['continente', 'salsa', 'wells']);
  assert.equal(r.salsa[0].lat, 41.2);
  assert.equal(r.wells[0].m, 'Av. Lusíada, 1, 1500-392 Lisboa');
});

test('a mesma loja desenhada duas vezes conta uma, e fica a morada completa', () => {
  const r = G.semRepetidos([{ lat: 38.7, lon: -9.1, m: '' }, { lat: 38.7003, lon: -9.1, m: 'Rua A, 1000-001 Lisboa' }, { lat: 38.71, lon: -9.1, m: '' }]);
  assert.equal(r.length, 2);
  assert.equal(r[0].m, 'Rua A, 1000-001 Lisboa');
});

test('coordenadas longe do código postal dão nas vistas', () => {
  const z = G.zonasPostais(osm({ lat: 38.7, lon: -9.1, name: 'a', cp: '1000-001' }, { lat: 38.71, lon: -9.1, name: 'b', cp: '1000-002' }));
  assert.ok(G.desvio({ lat: 38.7, lon: -9.1, m: 'Rua A, 1000-009 Lisboa' }, z) < 3000);
  assert.ok(G.desvio({ lat: 41.1, lon: -8.6, m: 'Rua A, 1000-009 Lisboa' }, z) > 200000);
  assert.equal(G.desvio({ lat: 41.1, lon: -8.6, m: 'Rua A' }, z), null);
});

test('mapa.json: todos os pontos em Portugal, com texto, e sem lojas repetidas no mesmo sítio', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/mapa.json'), 'utf8'));
  assert.match(m.lido, /^\d{4}-\d\d-\d\d$/);
  assert.ok(Object.keys(m.lojas).length > 800);
  for (const k in m.lojas) for (const p of m.lojas[k]) {
    assert.ok(p.length === 3 && G.emPortugal({ lat: p[0], lon: p[1] }) && typeof p[2] === 'string', k + ' ' + p);
    assert.ok(!/[<>]|@|undefined|\ufffd/.test(p[2]), k + ' ' + p[2]);
  }
});

test('todos os museus grátis estão no mapa', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/mapa.json'), 'utf8')), d = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/dados.json'), 'utf8'));
  assert.deepEqual(d.ofertas.filter(o => o.fonte === 'Museus grátis' && !m.lojas[o.chave]).map(o => o.loja), []);
});
