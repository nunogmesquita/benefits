const test = require('node:test'), assert = require('node:assert');
const { atualizar, escolher, comFixas, escrever } = require('../leitor/atualizar'), { oferta } = require('../leitor/leitura');
console.log = () => {};
const n = (fonte, k) => Array.from({ length: k }, (_, i) => oferta({ id: `${fonte}:${i}`, fonte, loja: 'Loja ' + i, camada: 'desconto' }));
const vazio = () => ({ fontes: {}, ofertas: [] }), dia = d => new Date(Date.UTC(2026, 11, d, 6));

test('se o site mudar e vierem poucas ofertas, ficam as antigas e regista o erro', async () => {
  let k = 100; const f = { A: { dias: 1, ler: async () => n('A', k) } }, e = vazio();
  await atualizar(e, f, { agora: dia(1) }); k = 3; await atualizar(e, f, { agora: dia(2) });
  assert.equal(e.ofertas.length, 100); assert.match(e.fontes.A.erro, /só vieram 3/); assert.equal(e.fontes.A.ok, dia(1).toISOString());
  k = 90; await atualizar(e, f, { agora: dia(3) }); assert.equal(e.ofertas.length, 90); assert.equal(e.fontes.A.erro, undefined);
});
test('uma fonte em baixo não estraga as outras', async () => {
  const e = await atualizar(vazio(), { A: { dias: 1, ler: async () => { throw new Error('403'); } }, B: { dias: 1, ler: async () => n('B', 5) } });
  assert.equal(e.ofertas.length, 5); assert.equal(e.fontes.A.erro, '403');
});
test('fontes semanais só se leem uma vez por semana', async () => {
  let vezes = 0; const f = { S: { dias: 7, ler: async () => { vezes++; return n('S', 1); } } }, e = vazio();
  for (let d = 1; d <= 8; d++) await atualizar(e, f, { agora: dia(d) });
  assert.equal(vezes, 2);
});
test('Picodi por partes: só troca as lojas lidas, tira as que desapareceram e avança', async () => {
  let v = 0; const pedidas = [];
  const f = { Picodi: { dias: 1, partes: 7, ler: async p => {
    pedidas.push(p); const l = v ? ['a'] : ['a', 'b'];
    const r = l.map(s => oferta({ id: `pc:${s}:${v}`, fonte: 'Picodi', loja: s, camada: 'portal' }));
    Object.assign(r, { lidas: l, existentes: v ? ['a', 'z'] : ['a', 'b'], completa: v !== 1 }); v++; return r; } } }, e = vazio();
  for (const d of [1, 2, 3]) await atualizar(e, f, { agora: dia(d) });
  assert.deepEqual(e.ofertas.map(o => o.id), ['pc:a:2']); assert.deepEqual(pedidas, [0, 1, 1]);
});
test('juntar as listas fixas duas vezes não duplica, e o ficheiro volta a ler-se', () => {
  const fixas = { coverflex: () => n('Coverflex', 2), continente: () => n('Cartão Continente', 2), parcerias: () => n('EDP', 1), museus: () => n('Museus grátis', 1), minhas: () => [oferta({ id: 'eu:x', fonte: 'MB WAY UP!', loja: 'X', camada: 'app' })], nomesIguais: () => ({ loja0: 'igual' }) };
  const e = comFixas(comFixas(vazio(), fixas), fixas);
  assert.equal(e.ofertas.length, 7); assert.equal(e.ofertas[0].chave, 'igual');
  assert.equal(JSON.parse(escrever({ ...e, atualizado: 'x' })).ofertas.length, 7);
});
test('o GitHub salta as fontes "mac", e o Mac só lê essas quando está na altura ou a última falhou', () => {
  const f = { A: { dias: 1 }, M: { dias: 7, mac: true } }, nomes = (e, o) => Object.keys(escolher(f, { fontes: e }, { agora: dia(8), ...o }));
  const lida = (d, erro) => ({ M: { ok: dia(d).toISOString(), ...(erro && { erro }) } });
  assert.deepEqual(nomes({}, { github: true }), ['A']); assert.deepEqual(nomes({}), ['A', 'M']);
  assert.deepEqual(nomes({}, { mac: true }), ['M']); assert.deepEqual(nomes(lida(1), { mac: true }), ['M']);
  assert.deepEqual(nomes(lida(5), { mac: true }), []); assert.deepEqual(nomes(lida(7, '403'), { mac: true }), ['M']);
});
