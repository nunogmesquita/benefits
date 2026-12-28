#!/usr/bin/env node
/**
 * Faz site/mapa.json: onde fica cada loja e museu. Corre-se à mão, de vez em quando:
 *   node leitor/moradas.js          usa o que já foi lido (pasta cache/) e só pede o que falta
 *   node leitor/moradas.js --ler    volta a ler tudo (uns 15 minutos)
 *   node leitor/moradas.js --sem-rede   não pergunta nada; deixa de fora as moradas ainda sem coordenadas
 *
 * De onde vêm as moradas, por ordem de confiança:
 *   1. dados/moradas.json      moradas dos sites das próprias lojas, revistas à mão
 *   2. Ordem dos Enfermeiros   morada e coordenadas na página de cada parceiro
 *   3. Cartão Jovem            a lista por trás do mapa deles
 *   4. OpenStreetMap           lojas com o mesmo nome ou marca (regras em dados/mapa-regras.json)
 * Moradas sem coordenadas passam pelos códigos postais do OpenStreetMap, da geoapi.pt e pelo Nominatim (um pedido
 * por segundo), e ficam guardadas em dados/coordenadas.json para não se voltar a perguntar.
 */
const fs = require('fs'), path = require('path');
const { buscar, esperar } = require('./rede.js');
const { chaveLoja } = require('./leitura.js');
const G = require('./lugares.js');

const RAIZ = path.join(__dirname, '..'), CACHE = path.join(RAIZ, 'cache');
const em = (...p) => path.join(RAIZ, ...p);
const ler = (f, vazio) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : vazio;
const gravar = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 1) + '\n');
const TUDO = process.argv.includes('--ler'), SEM_REDE = process.argv.includes('--sem-rede');

async function overpass(consulta) {
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: consulta }),
    headers: { 'user-agent': 'leitor-de-descontos/1.0' }, signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error('Overpass: ' + r.status);
  const t = await r.text();
  if (t.length < 10000) throw new Error('Overpass: resposta curta demais');
  return t;
}
const PT = 'area["ISO3166-1"="PT"][admin_level=2]->.p;';
const LUGARES = '[out:csv(::type,::id,::lat,::lon,name,brand,operator,"official_name","alt_name",shop,amenity,tourism,leisure,office,craft,healthcare,historic,sport,"addr:street","addr:housenumber","addr:postcode","addr:city",website;true;"\\t")][timeout:280][maxsize:1000000000];' + PT +
  '(nwr(area.p)[name][~"^(shop|amenity|tourism|leisure|office|craft|healthcare)$"~"."];nwr(area.p)[brand][~"^(shop|amenity|tourism|leisure|office)$"~"."];nwr(area.p)[historic][name];);out center;';
const TERRAS = '[out:csv(::lat,::lon,name,place;true;"\\t")][timeout:180];' + PT + 'node(area.p)[place~"^(city|town|village|suburb|quarter)$"][name];out;';

async function ficheiro(nome, fazer) {
  const f = path.join(CACHE, nome);
  if (TUDO || !fs.existsSync(f)) fs.writeFileSync(f, await fazer());
  return fs.readFileSync(f, 'utf8');
}

async function lerOE(ofertas) {
  const f = path.join(CACHE, 'oe.json'), c = TUDO ? {} : ler(f, {});
  const falta = SEM_REDE ? [] : ofertas.filter(o => o.fonte === 'Ordem dos Enfermeiros' && o.link && !c[o.id]);
  for (let i = 0; i < falta.length; i += 6) {
    await Promise.all(falta.slice(i, i + 6).map(async o => { const h = await buscar(o.link); if (h) c[o.id] = G.lerLugaresOE(h); }));
    if (i % 60 === 0) gravar(f, c);
    await esperar(500);
  }
  gravar(f, c);
  return c;
}

/** Coordenadas de uma morada: a porta certa no código postal, o meio da rua, ou o Nominatim. */
async function localizar(morada) {
  const cp = G.codigoPostal(morada);
  if (cp) {
    const t = await buscar('https://json.geoapi.pt/cp/' + cp);
    const d = t ? JSON.parse(t) : {}, pontos = (d.pontos || []).filter(p => Array.isArray(p.coordenadas));
    const antes = morada.slice(0, morada.search(/\d{4}-\d{3}/));
    const portas = antes.match(/\d+/g) || [];
    const certo = pontos.find(p => portas.includes(String(p.casa).replace(/\D.*$/, '')));
    const c = certo ? certo.coordenadas : d.centroide || (pontos[0] && pontos[0].coordenadas);
    if (c) return c;
  }
  const partes = morada.split(',').map(s => s.trim());
  // Da morada inteira para o fim dela: nomes de loja e andares no início confundem a procura
  for (const q of [morada, partes.slice(-3).join(', '), partes.slice(-2).join(', '), partes.slice(0, 1).concat(partes.slice(-1)).join(', ')]) {
    const t = await buscar('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=pt&limit=1&q=' + encodeURIComponent(q));
    const r = t ? JSON.parse(t)[0] : null;
    await esperar(1100);
    if (r && Number(r.place_rank) >= 26) return [Number(r.lat), Number(r.lon)];
  }
  return null;
}

(async () => {
  fs.mkdirSync(CACHE, { recursive: true });
  const D = ler(em('site', 'dados.json')), regras = ler(em('dados', 'mapa-regras.json')), mao = ler(em('dados', 'moradas.json'), {});
  const catDe = {};
  for (const c in D.categorias) D.categorias[c].forEach(k => { catDe[k] = c; });
  const lojas = [...new Set(D.ofertas.map(o => o.chave))].map(chave => ({ chave, cat: catDe[chave] || 'Outras' }));
  const existe = new Set(lojas.map(l => l.chave));

  const linhas = G.lerOsm(await ficheiro('osm.tsv', () => overpass(LUGARES)));
  const terras = (await ficheiro('terras.tsv', () => overpass(TERRAS))).split('\n').slice(1).filter(Boolean).map(l => l.split('\t'))
    .filter(c => /^(city|town|village|suburb|quarter)$/.test(c[3])).map(c => ({ lat: Number(c[0]), lon: Number(c[1]), nome: c[2] }));
  const cj = G.lerLugaresCJ(JSON.parse(await ficheiro('cj.json', async () => {
    const t = await buscar('https://www.cartaojovem.pt/Mapa/_GET_Mapa?loginFilter=False');
    if (!t) throw new Error('o mapa do Cartão Jovem não respondeu');
    return t;
  })));
  const oe = await lerOE(D.ofertas);
  const zonas = G.zonasPostais(linhas), pelaPorta = G.porCodigoPostal(linhas);

  // Moradas das próprias fontes, por loja
  const proprias = {}, junta = (k, p) => { (proprias[k] = proprias[k] || []).push(p); };
  for (const k in mao) mao[k].forEach(x => junta(k, Array.isArray(x) ? { m: x[0], lat: x[1], lon: x[2], certa: true } : { m: x }));
  const chaveOE = {};
  D.ofertas.forEach(o => { chaveOE[o.id] = o.chave; });
  for (const id in oe) {
    const k = chaveOE[id];
    if (!k || (regras.semOE || []).includes(k)) continue;
    const { co, moradas } = oe[id], livres = moradas.slice();
    co.forEach(c => {
      // Com várias moradas, cada coordenada fica com a da zona postal mais próxima
      livres.sort((a, b) => (G.desvio({ ...c, m: a }, zonas) ?? 1e9) - (G.desvio({ ...c, m: b }, zonas) ?? 1e9));
      junta(k, { ...c, m: livres.shift() || '' });
    });
    livres.forEach(m => junta(k, { m }));
  }
  cj.forEach(x => { const k = regras.marcasCJ[chaveLoja(x.marca)] || chaveLoja(x.marca); if (existe.has(k)) junta(k, { m: x.m, lat: x.lat, lon: x.lon }); });

  // Coordenadas em falta, ou longe da zona do código postal
  const fCoord = em('dados', 'coordenadas.json'), coord = ler(fCoord, {}), semLugar = [], trocadas = [];
  let pedidos = 0;
  for (const k in proprias) for (const p of proprias[k]) {
    const vista = (regras.moradas || {})[p.m];
    if (vista) { p.lat = vista[0]; p.lon = vista[1]; continue; }
    const longe = p.lat && !p.certa && G.desvio(p, zonas) > 15000;
    if (p.lat && G.emPortugal(p) && !longe) continue;
    if (!p.m) { p.lat = 0; continue; }
    const doOsm = coord[p.m] ? null : pelaPorta(p.m);
    if (doOsm) coord[p.m] = doOsm;
    if (!(p.m in coord) && !SEM_REDE) {
      coord[p.m] = await localizar(p.m);
      if (++pedidos % 20 === 0) { gravar(fCoord, coord); console.log('  ' + pedidos + ' moradas procuradas'); }
      await esperar(1000);
    }
    const c = coord[p.m], novo = c && { m: p.m, lat: c[0], lon: c[1] };
    const serve = novo && G.emPortugal(novo) && !(G.desvio(novo, zonas) > 15000);
    if (longe) trocadas.push(k + ': ' + p.m + (serve ? '' : ' (retirada)'));
    if (serve) { p.lat = c[0]; p.lon = c[1]; } else { p.lat = 0; semLugar.push(k + ': ' + p.m); }
  }
  if (!SEM_REDE) gravar(fCoord, coord);

  const osm = G.procurarOsm(linhas, lojas, regras), perto = G.terraPerto(terras), saida = {};
  for (const { chave: k } of lojas) {
    const minhas = (proprias[k] || []).filter(p => p.lat);
    const deles = osm[k] || [];
    // Uma casa única fica com a sua morada; numa cadeia, o OpenStreetMap completa a lista
    const cadeia = !minhas.length || G.semRepetidos(deles).length > 3 && !regras.soProprias.includes(k);
    const pts = G.semRepetidos(cadeia ? minhas.concat(deles) : minhas, cadeia && minhas.length ? 250 : 120);
    if (pts.length) saida[k] = pts.map(p => [+p.lat.toFixed(5), +p.lon.toFixed(5), p.m || perto(p)]);
  }
  for (const k in regras.fixos) if (existe.has(k)) saida[k] = regras.fixos[k];

  const chaves = Object.keys(saida).sort(), n = chaves.reduce((s, k) => s + saida[k].length, 0);
  fs.writeFileSync(em('site', 'mapa.json'), '{"lido":"' + new Date().toISOString().slice(0, 10) + '","lojas":{\n' +
    chaves.map(k => JSON.stringify(k) + ':' + JSON.stringify(saida[k])).join(',\n') + '\n}}\n');
  gravar(path.join(CACHE, 'relatorio.json'), { semLugar, trocadas, semPonto: lojas.filter(l => !saida[l.chave]).map(l => l.chave) });
  console.log(chaves.length + ' de ' + lojas.length + ' lojas no mapa, ' + n + ' moradas; ' + semLugar.length + ' moradas sem coordenadas (cache/relatorio.json)');
})().catch(e => { console.error(e); process.exit(1); });
