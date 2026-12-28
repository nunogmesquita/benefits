/**
 * Onde ficam as lojas, para o mapa. Funções puras, sem pedidos à rede: testam-se com exemplos.
 * Um ponto é { lat, lon, m } (m = morada, pode vir vazia).
 */
const { texto, chaveLoja } = require('./leitura.js');

/** "Pingo Doce & Go" -> "pingo doce e go" */
function palavras(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' e ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function metros(a, b) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}

/** Continente, Madeira ou Açores. Apanha coordenadas a zero, trocadas ou sem o ponto. */
function emPortugal(p) {
  const d = (a, b, c, e) => p.lat >= a && p.lat <= b && p.lon >= c && p.lon <= e;
  return d(36.9, 42.2, -9.6, -6.1) || d(32.3, 33.2, -17.4, -16.2) || d(36.8, 39.8, -31.4, -24.9);
}

const CP = /\b([1-9]\d{3}) ?- ?(\d{3})\b/;
const codigoPostal = m => { const x = CP.exec(m || ''); return x ? x[1] + '-' + x[2] : ''; };

/* ---------- Ordem dos Enfermeiros: coordenadas no script da página, morada no bloco de contactos ---------- */
const OE_FIM = /^(telefones?|telem[óo]ve(l|is)|e-?mails?|tel\b|fax|hor[áa]rio|website|site|formul[áa]rio|linha|apoio|contactos?|whats)/i;
const OE_TITULO = /^(moradas?|localiza[çc](ão|ões)|lojas?|academias|onde estamos|endereços?)\s*:?$/i;
function lerLugaresOE(html) {
  const co = [...html.matchAll(/latAndLongList\.push\("([^"]*)"\)/g)].map(m => m[1].split(';').map(Number))
    .filter(c => c.length === 2 && c.every(isFinite)).map(c => ({ lat: c[0], lon: c[1] })).filter(emPortugal);
  const k = html.indexOf('id="contactsTextArea"');
  if (k < 0) return { co, moradas: [] };
  const z = html.indexOf('social-icons', k);
  const linhas = html.slice(html.indexOf('>', k) + 1, z < 0 ? k + 4000 : html.lastIndexOf('<', z))
    .replace(/<br[^>]*>|<\/(p|div|li|h\d)>/gi, '\n').split('\n').map(texto).filter(Boolean);
  return { co, moradas: moradasDe(linhas) };
}
/** Junta as linhas até ao código postal; telefones e títulos separam moradas. */
function moradasDe(linhas) {
  const r = [];
  let b = [];
  for (const l of linhas) {
    if (OE_TITULO.test(l)) { b = []; continue; }
    if (OE_FIM.test(l) || /^[\d +()|/.-]{9,}$/.test(l) || /@|https?:|www\./.test(l)) { b = []; continue; }
    if (CP.test(l)) { r.push([...b.slice(-3), l].join(', ').replace(/\s*,(\s*,)+/g, ',').replace(CP, '$1-$2')); b = []; } else b.push(l);
  }
  return r;
}

/* ---------- Cartão Jovem: a lista por trás do mapa deles ---------- */
function lerLugaresCJ(lista) {
  return lista.map(x => {
    const cp = codigoPostal(x.CodigoPostal), terra = texto(x.Localidade);
    return { marca: texto(x.ParceiroMarca), lat: Number(x.Latitude) || 0, lon: Number(x.Longitude) || 0,
      m: [texto(x.Morada).replace(/[\s,]+$/, ''), [cp, terra].filter(Boolean).join(' ')].filter(Boolean).join(', ') };
  });
}

/* ---------- OpenStreetMap ---------- */
const COLUNAS = ['tipo', 'id', 'lat', 'lon', 'name', 'brand', 'operator', 'official_name', 'alt_name', 'shop', 'amenity', 'tourism', 'leisure',
  'office', 'craft', 'healthcare', 'historic', 'sport', 'rua', 'porta', 'cp', 'terra', 'site'];
const ETIQUETAS = ['shop', 'amenity', 'tourism', 'leisure', 'office', 'craft', 'healthcare', 'historic'];
function lerOsm(tsv) {
  return tsv.split('\n').slice(1).filter(Boolean).map(l => {
    const c = l.split('\t').map(s => s.replace(/^"(.*)"$/, '$1').replace(/""/g, '"')), o = {};
    COLUNAS.forEach((n, i) => { o[n] = c[i] || ''; });
    o.lat = Number(o.lat); o.lon = Number(o.lon);
    o.etq = ETIQUETAS.filter(n => o[n]).map(n => n + '=' + o[n])[0] || '';
    return o;
  }).filter(o => o.lat && o.lon);
}

/* O tipo de sítio que faz sentido em cada categoria: evita pôr a loja "Oscar" num bar com o mesmo nome. */
const COMIDA = 'shop=(supermarket|convenience|bakery|pastry|coffee|tea|chocolate|confectionery|frozen_food|wine|alcohol|deli|butcher|seafood|greengrocer|wholesale|food|health_food|farm|cheese|ice_cream)|amenity=(restaurant|cafe|fast_food|ice_cream|bar|pub|food_court)|craft=(winery|caterer|confectionery)';
const DORMIR = 'tourism=(hotel|guest_house|hostel|apartment|chalet|camp_site|caravan_site|motel)|leisure=(resort|marina)|historic=manor';
const TIPOS = {
  'Comer e beber': COMIDA,
  'Viagens': DORMIR + '|amenity=(car_rental|motorcycle_rental|restaurant)|shop=(travel_agency|ticket|car)|office=(travel_agent|guide)|craft=winery',
  'Carro e mota': 'amenity=(fuel|car_wash|car_rental)|shop=(car|car_repair|car_parts|motorcycle|motorcycle_repair|tyres)|craft=glaziery',
  'Moda': 'shop=(clothes|shoes|bag|jewelry|fashion_accessories|watches|sunglasses|optician|leather|tailor|boutique|locksmith|department_store|sports|surf|gift|baby_goods|cosmetics)|craft=(key_cutter|shoemaker|jeweller)',
  'Saúde e beleza': 'shop=(optician|perfumery|cosmetics|chemist|beauty|hairdresser|medical_supply|massage|nutrition_supplements|herbalist|hearing_aids|convenience|variety_store|sports|shoes)|amenity=(pharmacy|clinic|dentist|doctors|hospital)|healthcare=|tourism=(hotel|chalet)',
  'Desporto': 'shop=(sports|clothes|shoes|outdoor|bicycle|surf|nutrition_supplements)|leisure=(fitness_centre|sports_centre|sports_hall|golf_course|pitch|dance)|tourism=(tours|theme_park)|office=company',
  'Casa': 'shop=(furniture|interior_decoration|houseware|electronics|appliance|doityourself|hardware|trade|paint|bed|carpet|garden_centre|laundry|dry_cleaning|gift|clothes|lighting|kitchen|curtain|department_store|supermarket|general_store)|office=energy_supplier',
  'Tecnologia': 'shop=(electronics|mobile_phone|mobile_phone_accessories|mobile_phone_repair|telecommunication|computer|appliance|photo)|office=telecommunication|craft=electronics_repair',
  'Animais': 'shop=(pet|pet_grooming)|amenity=(veterinary|animal_boarding)',
  'Crianças': 'shop=(baby_goods|toys|clothes|hairdresser)|amenity=(kindergarten|childcare|cafe|party_venue|school|hospital)|tourism=theme_park',
  'Formação': 'amenity=(language_school|school|prep_school|university|college)|leisure=(dance|hackerspace)|office=(educational_institution|association)',
  'Cultura e lazer': 'tourism=(museum|gallery|theme_park|zoo|aquarium|attraction)|amenity=(cinema|theatre|arts_centre|museum|place_of_worship|events_venue)|leisure=(bowling_alley|escape_game|sports_centre|trampoline_park|dance|water_park|park|swimming_pool)|historic=(monastery|castle)|shop=(books|art|ticket|video_games)|office=guide',
  'Serviços e finanças': 'amenity=(bank|coworking_space|money_transfer|bureau_de_change)|shop=(dry_cleaning|laundry|stationery|copyshop|books|locksmith|shoe_repair|repair|shoes|car_repair)|office=(insurance|coworking|financial)|craft=(key_cutter|shoemaker)'
};
const SOLTAS = 'shop=|tourism=hotel|amenity=(fast_food|restaurant|cafe|dentist)|leisure=sports_centre';
const NUNCA = /charging_station|vending|vacant|=yes$|amenity=atm/;
function tipoCerto(etq, cat, extra) {
  if (extra) return new RegExp(extra).test(etq);
  return !NUNCA.test(etq) && new RegExp('^(' + (TIPOS[cat] || SOLTAS) + ')').test(etq);
}

function moradaOsm(o) {
  const rua = [o.rua, o.porta].filter(Boolean).join(', ');
  return [rua, [rua && CP.test(o.cp) ? o.cp : '', o.terra].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

/**
 * Procura cada loja no OpenStreetMap: nome, marca ou nome alternativo iguais, ou os começos de nome das regras.
 * lojas: [{ chave, cat }]; regras: { sem: [chaves], comeca: { chave: [começos] }, tipos: { chave: expressão } }
 */
function procurarOsm(linhas, lojas, regras) {
  const cat = new Map(lojas.map(l => [l.chave, l.cat])), sem = new Set(regras.sem), comeca = new Map(), r = {};
  for (const k in regras.comeca) for (const c of regras.comeca[k]) comeca.set(c, (comeca.get(c) || []).concat(k));
  for (const o of linhas) {
    const achadas = new Set([o.name, o.brand, o.operator, o.official_name, ...o.alt_name.split(';')].map(chaveLoja).filter(k => cat.has(k) && !sem.has(k)));
    for (const n of [o.name, o.brand]) {
      const w = palavras(n).split(' ');
      for (let i = 1; i <= w.length; i++) (comeca.get(w.slice(0, i).join(' ')) || []).forEach(k => cat.has(k) && achadas.add(k));
    }
    for (const k of achadas) if (tipoCerto(o.etq, cat.get(k), regras.tipos[k])) (r[k] = r[k] || []).push({ lat: o.lat, lon: o.lon, m: moradaOsm(o), etq: o.etq });
  }
  for (const k in r) r[k] = predominantes(r[k]);
  return r;
}
/** Em marcas com muitos pontos, um tipo raro costuma ser engano (um restaurante chamado Salsa). */
function predominantes(pts) {
  if (pts.length < 8) return pts;
  const n = {};
  pts.forEach(p => { const g = p.etq.split('=')[0]; n[g] = (n[g] || 0) + 1; });
  return pts.filter(p => n[p.etq.split('=')[0]] >= pts.length * 0.1);
}

/** Junta pontos da mesma loja a menos de `raio` metros. Fica o primeiro, com a morada mais completa. */
function semRepetidos(pts, raio = 120) {
  const r = [];
  for (const p of pts) {
    const q = r.find(x => metros(x, p) < raio);
    if (!q) r.push({ lat: p.lat, lon: p.lon, m: p.m || '' });
    else if (!codigoPostal(q.m) && (codigoPostal(p.m) || (p.m || '').length > q.m.length)) q.m = p.m;
  }
  return r;
}

/** O centro de cada zona postal (4 algarismos), para apanhar coordenadas que não batem com a morada. */
function zonasPostais(linhas) {
  const z = {};
  linhas.forEach(o => { const m = /^(\d{4})/.exec(o.cp); if (m && CP.test(o.cp)) (z[m[1]] = z[m[1]] || []).push(o); });
  const meio = v => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  Object.keys(z).forEach(k => { z[k] = { lat: meio(z[k].map(o => o.lat)), lon: meio(z[k].map(o => o.lon)), n: z[k].length }; });
  return z;
}
/**
 * Coordenadas de uma morada pelos sítios do OpenStreetMap com o mesmo código postal: a mesma porta ou,
 * se estiverem todos juntos (um centro comercial, uma rua curta), o meio deles. Devolve uma função.
 */
function porCodigoPostal(linhas) {
  const g = new Map(), meio = v => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  linhas.forEach(o => { const c = codigoPostal(o.cp); if (c) { if (!g.has(c)) g.set(c, []); g.get(c).push(o); } });
  return morada => {
    const c = codigoPostal(morada), v = g.get(c);
    if (!v) return null;
    const antes = palavras(morada.slice(0, morada.indexOf(c))), portas = antes.match(/\d+/g) || [];
    const porta = v.find(o => o.porta && portas.includes(o.porta.replace(/\D.*$/, '')) && antes.includes(palavras(o.rua).split(' ').pop()));
    if (porta) return [porta.lat, porta.lon];
    const m = { lat: meio(v.map(o => o.lat)), lon: meio(v.map(o => o.lon)) };
    const perto = v.filter(o => metros(o, m) < 300).length;
    return perto >= v.length * 0.7 ? [m.lat, m.lon] : null;
  };
}
/** Distância (m) entre um ponto e a zona do seu código postal; null se não se souber. */
function desvio(p, zonas) {
  const cp = codigoPostal(p.m), z = cp && zonas[cp.slice(0, 4)];
  return z ? metros(p, z) : null;
}

/** O nome da terra mais próxima, para os pontos sem morada. terras: [{ lat, lon, nome }] */
function terraPerto(terras) {
  const g = new Map(), id = (a, b) => Math.floor(a * 10) + ',' + Math.floor(b * 10);
  terras.forEach(t => { const k = id(t.lat, t.lon); if (!g.has(k)) g.set(k, []); g.get(k).push(t); });
  return p => {
    let melhor = '', d = 12000;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of g.get(id(p.lat + i / 10, p.lon + j / 10)) || []) {
      const x = metros(p, t); if (x < d) { d = x; melhor = t.nome; }
    }
    return melhor;
  };
}

module.exports = { palavras, metros, emPortugal, codigoPostal, lerLugaresOE, moradasDe, lerLugaresCJ, lerOsm, tipoCerto, moradaOsm,
  procurarOsm, semRepetidos, zonasPostais, porCodigoPostal, desvio, terraPerto };
