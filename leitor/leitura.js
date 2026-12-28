/**
 * Funções puras: transformam o HTML/JSON de cada site em ofertas.
 * Não fazem pedidos à rede, por isso testam-se com exemplos.
 */


var ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', euro: '€', bull: '•' };

function texto(html) {
  return String(html == null ? '' : html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCodePoint(parseInt(n, 16)); })
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCodePoint(Number(n)); })
    .replace(/&([a-z]+);/gi, function (m, n) { return ENTIDADES[n.toLowerCase()] || m; })
    .replace(/\s+/g, ' ').trim();
}

/** "Rádio Popular", "radio-popular" e "RADIO POPULAR" ficam com a mesma chave. */
function chaveLoja(nome) {
  return String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/\.(pt|com|es|net|eu)\b/g, '')
    .replace(/\b(portugal|loja online|online store)\b/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function numero(s) { return Number(String(s).replace(/\s/g, '').replace(',', '.')); }

/** Lê "Até 20%", "5,00€", "Até 20 cênt./litro", "10% a 15%", "Condições OE"... */
function lerDesconto(txt) {
  var t = texto(txt);
  var ate = /\b(at[eé]|up to)(?=\s|\d)/i.test(t) || /at[ée]\s*\d/i.test(t);
  var litro = t.match(/(\d+(?:[.,]\d+)?)\s*(?:c[eê]nt|cts?)[^\d]*?(?:litro|\/\s*l)/i);
  if (litro) return { valor: numero(litro[1]) / 100, unidade: '€/L', ate: ate };
  var pct = [], re = /(\d+(?:[.,]\d+)?)\s*%/g, m;
  while ((m = re.exec(t))) pct.push(numero(m[1]));
  if (pct.length) {
    var max = Math.max.apply(null, pct);
    if (max > 0 && max <= 100) return { valor: max, unidade: '%', ate: ate || pct.some(function (p) { return p !== max; }) };
  }
  var eur = t.match(/(\d+(?:[.,]\d+)?)\s*(?:€|eur)/i) || t.match(/€\s*(\d+(?:[.,]\d+)?)/);
  if (eur && numero(eur[1]) > 0) return { valor: numero(eur[1]), unidade: '€', ate: ate };
  return { valor: '', unidade: '', ate: false };
}

function lerOnde(txt) {
  var t = String(txt || '').toLowerCase();
  var online = /\bonline\b|\bno site\b|\bna app\b/.test(t);
  var fisica = /lojas? f[ií]sicas?|em loja\b|no hotel|no restaurante|nos restaurantes|gin[aá]sios|nos postos|no recinto|no resort|snack-bar|nas lojas(?! online)|lojas aderentes/.test(t);
  if (online && !fisica) return 'online';
  if (fisica && !online) return 'loja';
  return '';
}

/** Data dd/mm/aa(aa) -> aaaa-mm-dd */
function dataIso(s) {
  var m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})/);
  if (!m) return '';
  var ano = m[3].length === 2 ? '20' + m[3] : m[3];
  return ano + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}

/** Endereço completo do logótipo. Só https, que é o que a página aceita. */
function imagem(src, site) {
  var s = texto(src);
  if (!s) return '';
  try { s = new URL(s, site).href; } catch (e) { return ''; }
  return /^https:/.test(s) ? s : '';
}

function oferta(o) {
  var d = o.desconto || {};
  var loja = String(o.loja || '').replace(/\s+/g, ' ').trim();
  return {
    id: o.id, fonte: o.fonte, loja: loja, chave: chaveLoja(loja), camada: o.camada, tipo: o.tipo || '',
    valor: d.valor === undefined ? '' : d.valor, unidade: d.unidade || '', ate: !!d.ate,
    ambito: o.ambito || 'geral', titulo: o.titulo || '', codigo: o.codigo || '', link: o.link || '',
    onde: o.onde || '', local: o.local || '', categoria: o.categoria || '', validade: o.validade || '',
    notas: o.notas || '', maximo: o.maximo || '', imagem: o.imagem || '', fundo: o.fundo || '', credito: o.credito || ''
  };
}

/* ---------- Ordem dos Enfermeiros ---------- */

function lerEnfermeiros(html) {
  return String(html).split('id="block-benefit"').slice(1).map(function (b) {
    var link = (b.match(/href="([^"]*\/conteudos\/[^"]+)"/) || [])[1];
    var nome = (b.match(/class="listing-heading"[^>]*>([\s\S]*?)<\/p>/) || [])[1];
    if (!link || !nome) return null;
    link = texto(link);
    // O site corta a imagem à medida; pede-se inteira e pequena
    var img = ((b.match(/<img[^>]*\bsrc="([^"]+)"/) || [])[1] || '').split('?')[0];
    var desc = texto((b.match(/class="discount"[^>]*>([\s\S]*?)<\/p>/) || [])[1]);
    var corpo = (b.match(/bloglist-text"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '';
    var local = texto((corpo.match(/class="location"[^>]*>([\s\S]*?)<\/p>/) || [])[1]);
    var tipo = texto(corpo.replace(/<p class="location"[\s\S]*?<\/p>/g, ''));
    return oferta({
      id: 'oe:' + link.replace(/\/+$/, '').split('/').pop(), fonte: 'Ordem dos Enfermeiros', loja: texto(nome),
      camada: 'desconto', tipo: 'Desconto de membro', desconto: lerDesconto(desc), titulo: desc || 'Ver condições',
      link: 'https://www.ordemenfermeiros.pt' + encodeURI(link), local: local, categoria: tipo,
      notas: 'Só com cédula profissional', imagem: img && imagem(img + '?mode=max&width=120&height=120', 'https://www.ordemenfermeiros.pt')
    });
  }).filter(Boolean);
}

/* ---------- Cartão Jovem ---------- */

/** O mapa traz uma linha por morada; aqui fica uma oferta por marca. */
function lerCartaoJovemMapa(json) {
  var porMarca = {};
  JSON.parse(json).forEach(function (x) {
    var loja = texto(x.ParceiroMarca);
    var k = chaveLoja(loja);
    if (!k) return;
    var o = porMarca[k];
    if (!o) {
      var site = x.pmWebSite || x.Website || '';
      porMarca[k] = o = oferta({
        id: 'cj:' + k, fonte: 'Cartão Jovem', loja: loja, camada: 'desconto', tipo: 'Desconto de membro',
        desconto: lerDesconto(x.Desconto), titulo: texto(x.Desconto), categoria: texto(x.Categoria),
        link: /^https?:/i.test(site) ? site : 'https://www.cartaojovem.pt/Vantagens/Nacionais'
      });
      o._locais = [];
    }
    var l = texto(x.Localidade);
    if (l && o._locais.indexOf(l) < 0) o._locais.push(l);
  });
  return Object.keys(porMarca).map(function (k) {
    var o = porMarca[k], n = o._locais.length;
    o.local = n > 4 ? o._locais.slice(0, 4).join(', ') + ' e mais ' + (n - 4) : o._locais.join(', ');
    delete o._locais;
    return o;
  });
}

function lerCartaoJovemLista(html) {
  var vistos = {}, r = [], re = /href="\/Vantagens\/Parceiro\/(\d+)"[\s\S]*?<h2>([\s\S]*?)<\/h2>/g, m;
  while ((m = re.exec(html))) {
    if (!vistos[m[1]]) { vistos[m[1]] = 1; r.push({ id: m[1], loja: texto(m[2]) }); }
  }
  return r;
}

function lerCartaoJovemParceiro(html, id) {
  var nome = texto((html.match(/class="parceiro-nome"[^>]*>([\s\S]*?)<\/h1>/) || [])[1]);
  if (!nome) return null;
  var desc = texto((html.match(/class="vantagem-desconto[^"]*"[^>]*>([\s\S]*?)<\/h3>/) || [])[1]);
  function bloco(t) {
    return texto((html.match(new RegExp('>' + t + '<\\/span>[\\s\\S]*?class="content-wrapper"[^>]*>([\\s\\S]*?)<\\/div>')) || [])[1]);
  }
  var descricao = bloco('Descri(?:ção|&#231;&#227;o)'), cond = bloco('Condi(?:ções|&#231;&#245;es)');
  return oferta({
    id: 'cj:' + chaveLoja(nome), fonte: 'Cartão Jovem', loja: nome, camada: 'desconto', tipo: 'Desconto de membro',
    desconto: lerDesconto(desc), titulo: (descricao || desc).slice(0, 220),
    ambito: /na aquisição d[oae]s? cartão/i.test(descricao || desc) ? 'selecionado' : 'geral', // desconto num cartão da loja, não nas compras
    notas: cond.length > 400 ? cond.slice(0, 400).replace(/[\s,;:.(–-]*\s\S*$/, '') + '…' : cond, // o resto lê-se na página do parceiro
    categoria: texto((html.match(/class="categoria-titulo"[^>]*>([\s\S]*?)<\/h2>/) || [])[1]),
    onde: lerOnde(descricao + ' ' + cond), link: 'https://www.cartaojovem.pt/Vantagens/Parceiro/' + id,
    imagem: imagem((html.match(/<img src="([^"]+)" alt="Log[^" ]*tipo /) || [])[1], 'https://www.cartaojovem.pt')
  });
}

/* ---------- beruby ---------- */

function lerBeruby(json, categoria) {
  return (JSON.parse(json).widgets || []).filter(function (w) { return w.name && w.payment; }).map(function (w) {
    return oferta({
      id: 'bb:' + w.id, fonte: 'beruby', loja: texto(w.name), camada: 'portal', tipo: 'Cashback',
      desconto: lerDesconto(w.payment), titulo: 'Cashback ' + texto(w.payment), categoria: categoria,
      link: 'https://pt.beruby.com/', onde: 'online', notas: 'Entra na loja a partir do beruby',
      imagem: imagem(String(w.image_path || '').replace(/_60\.png$/, '_100.png'), 'https://pt.beruby.com')
    });
  }).filter(function (o) { return o.valor !== ''; }); // "0,00%" ou "-": sem cashback de momento
}

/* ---------- Picodi ---------- */

function lerPicodiLojas(html) {
  var i = html.indexOf('class="retailers"');
  var r = [], vistos = {}, re = /<li><a href="\/pt\/([a-z0-9-]+)">([\s\S]*?)<\/a><\/li>/g, m;
  var zona = i < 0 ? '' : html.slice(i);
  while ((m = re.exec(zona))) if (!vistos[m[1]]) { vistos[m[1]] = 1; r.push({ slug: m[1], loja: texto(m[2]) }); }
  return r;
}

function lerPicodiLoja(html, slug, loja) {
  var link = 'https://www.picodi.com/pt/' + slug, r = [];
  var cb = texto((html.match(/g--highlight">([^<]*CASHBACK[^<]*)</) || [])[1]);
  if (cb) {
    r.push(oferta({
      id: 'pc:' + slug + ':cashback', fonte: 'Picodi', loja: loja, camada: 'portal', tipo: 'Cashback',
      desconto: lerDesconto(cb), titulo: 'Cashback ' + cb.replace(/\s*CASHBACK/i, ''), link: link, onde: 'online',
      notas: 'Entra na loja a partir do Picodi'
    }));
  }
  html.split(/<li class="of of--row type-/).slice(1).forEach(function (b) {
    var id = (b.match(/data-offer-id="(\d+)"/) || [])[1];
    var titulo = texto((b.match(/class="of__title">([\s\S]*?)<\/h3>/) || [])[1]);
    if (!id || !titulo) return;
    var codigo = /^code/.test(b);
    var fim = (b.match(/data-c=(\d{4})\/(\d{2})\/(\d{2})/) || []);
    var geral = /primeira (compra|encomenda)|todas? as? (compra|encomenda|loja)|todo o site|em tudo/i.test(titulo);
    var desconto = lerDesconto((b.match(/class="discount__value">([\s\S]*?)<\/span>/) || [])[1]);
    if (/^at[eé]\s/i.test(titulo)) desconto.ate = true; // o selo diz "40%", o título diz "Até 40%"
    r.push(oferta({
      id: 'pc:' + slug + ':' + id, fonte: 'Picodi', loja: loja, camada: codigo ? 'desconto' : 'promo',
      tipo: codigo ? 'Código' : 'Promoção', titulo: titulo, link: link + '#cid=' + id, onde: 'online',
      desconto: desconto,
      ambito: codigo && geral ? 'geral' : 'selecionado',
      validade: fim[1] && fim[1] !== '2099' ? fim[1] + '-' + fim[2] + '-' + fim[3] : '',
      notas: codigo ? 'Código visível na página do Picodi' : ''
    }));
  });
  // Uma vez por loja chega: são muitas ofertas por página. O og:image não serve: quase sempre é um anúncio do Picodi
  if (r.length) r[0].imagem = imagem((html.match(/class="hero-shop__img[^>]*?\bsrc="([^"]+)"/) || [])[1]);
  return r;
}

/* ---------- MB WAY UP! ---------- */

function lerMbwayCashback(html) {
  var r = [], vistos = {}, partes = String(html).split(/class="iwt-text"[^>]*>/).slice(1);
  var antes = String(html).split(/class="iwt-text"[^>]*>/); // o logótipo vem logo antes do nome
  partes.forEach(function (b, i) {
    var loja = texto(b.slice(0, b.indexOf('</div>')));
    var c = texto((b.match(/<p>\s*(\d[\d.,]*\s*% cashback[\s\S]*?)<\/p>/i) || [])[1]);
    if (!loja || !c) return;
    var id = 'mw:' + chaveLoja(loja) + ':' + chaveLoja(c);
    if (vistos[id]) return;
    vistos[id] = 1;
    var primeira = /primeiro pagamento/i.test(c);
    r.push(oferta({
      id: id, fonte: 'MB WAY UP!', loja: loja, camada: 'app', tipo: 'Cashback', desconto: lerDesconto(c),
      titulo: c, onde: lerOnde(c), link: 'https://www.mbway.pt/mb-way-up/cashback-e-desafios/',
      ambito: primeira ? 'selecionado' : 'geral',
      notas: primeira ? 'Só no primeiro pagamento' : 'Paga com MB WAY',
      imagem: imagem((antes[i].match(/class="iwt-icon">\s*<img[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/div>\s*<div\s*$/) || [])[1])
    }));
  });
  // Várias percentagens para a mesma loja: a conta automática usa só a mais baixa
  var minimo = {};
  r.forEach(function (o) { if (o.ambito === 'geral') minimo[o.chave] = Math.min(o.valor, minimo[o.chave] || 100); });
  r.forEach(function (o) {
    if (o.ambito === 'geral' && o.valor > minimo[o.chave]) {
      o.ambito = 'selecionado';
      o.notas = 'O MB WAY mostra várias percentagens para esta loja; confirma na app qual se aplica';
    }
  });
  return r;
}

function lerMbwayPromos(html) {
  var r = [], vistos = {}, re = /href="(https:\/\/www\.mbway\.pt\/promocoes\/[^"]+)"/g, m;
  while ((m = re.exec(html))) if (!vistos[m[1]]) { vistos[m[1]] = 1; r.push(m[1]); }
  return r;
}

function lerMbwayPromo(html, url) {
  var loja = texto((html.match(/>\s*Ir para\s+([^<]+)</) || [])[1]);
  if (!loja) return null;
  if (loja === loja.toUpperCase() && loja.length > 3) loja = loja.charAt(0) + loja.slice(1).toLowerCase();
  var t = texto(html);
  var frase = (t.match(/((?:Compre|Compra|Pague|Paga|Usufrua|Usufrui) (?:(?!Revelar)[\s\S]){10,260}?\.)\s*(?:Válido para[^.]*\.\s*)?Revelar código/) || [])[1] || '';
  var minimo = (t.match(/Válido para compras[^.]*\./) || [])[0] || '';
  var i = t.indexOf('Válido de');
  var datas = i < 0 ? [] : t.slice(i, i + 60).match(/\d{2}\/\d{2}\/\d{4}/g) || [];
  var acumula = /acumul[áa]vel com outras promo/i.test(t);
  var so = (t.match(/elegível em compras de ([^.]*?)(?: e acumul|\.)/) || [])[1] || '';
  return oferta({
    id: 'mwd:' + url.replace(/\/+$/, '').split('/').pop(), fonte: 'MB WAY UP!', loja: loja, camada: 'desconto',
    tipo: 'Desconto direto', desconto: lerDesconto(frase), titulo: frase || 'Desconto com MB WAY (ver condições)',
    link: url, validade: dataIso(datas[1]), onde: /loja online/i.test(frase) ? 'online' : '',
    ambito: so || /selecionad/i.test(frase) ? 'selecionado' : 'geral',
    notas: [minimo, so ? 'Só ' + so + '.' : '', acumula ? 'Acumulável com outras promoções.' : '',
      'Código na página do MB WAY; paga com MB WAY.'].filter(Boolean).join(' '),
    imagem: imagem((html.match(/<img src="([^"]+)" \/>/) || [])[1])
  });
}

/* ---------- Vodafone Happy ---------- */

var HAPPY = { servicos: 'Serviços', casa: 'Casa', hobbies: 'Lazer', viagens_: 'Viagens', lifestyle: 'Restaurante' };

/** A página pública só mostra os parceiros; o desconto vê-se na app. */
function lerHappy(html) {
  return String(html).split('<li id="').slice(1).map(function (b) {
    var grupo = (b.match(/^([a-z_]+)-\d+" class="js-carousel-slide/) || [])[1];
    var img = (b.split('</li>')[0].match(/<img[^>]*\btitle="[^"]+"[^>]*>/) || [''])[0], nome = texto((img.match(/\btitle="([^"]+)"/) || [])[1]);
    if (!grupo || grupo === 'carousel' || !nome) return null;
    return oferta({
      id: 'vh:' + chaveLoja(nome), fonte: 'Vodafone Happy', loja: nome, camada: 'desconto', tipo: 'Desconto de cliente',
      titulo: 'Vê o desconto na app My Vodafone', link: 'https://www.vodafone.pt/happy.html', categoria: HAPPY[grupo] || '',
      notas: 'Só para clientes Vodafone. Na app, toca em Vodafone Happy.',
      imagem: imagem(((img.match(/\bdata-srcset="([^" ]+)/) || [])[1] || '').replace('web.1920.', 'web.320.'), 'https://www.vodafone.pt')
    });
  }).filter(Boolean);
}

/* ---------- Edenred (vantagens do utilizador do cartão) ---------- */

/** Filtros da página e o nome que ajuda a arrumar a loja. Se uma loja está em vários, ganha o primeiro. */
var EDENRED = [['animais', 'Animais'], ['combustivel', 'Combustível'], ['servicos-auto', 'Serviços auto'], ['telecomunicacoes', 'Telecomunicações'],
  ['jornais-e-revistas', 'Cultura'], ['ginasios-e-desporto', 'Ginásios e desporto'], ['moda', 'Moda'], ['alimentacao', 'Alimentação'],
  ['beleza', 'Beleza'], ['seguros-planos', 'Seguros'], ['financas', 'Finanças'], ['formacao', 'Formação'], ['educacao', 'Formação'],
  ['infancia', 'Crianças'], ['tecnologia', 'Tecnologia'], ['cultura-e-lazer', 'Cultura e lazer'], ['energia', 'Energia'], ['casa', 'Casa'],
  ['saude-e-bem-estar', 'Saúde'], ['apoio-senior', 'Serviços']];

function lerEdenred(html) {
  return String(html).split('class="benefits-col"').slice(1).map(function (b) {
    var titulo = texto((b.match(/class="beneficts-title"[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
    var corpo = (b.match(/class="text-small"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '', t = texto(corpo);
    if (!titulo || /regressa em breve/i.test(t)) return null; // anunciada, mas suspensa
    // O nome só vem no texto do logótipo; quando falta, é o primeiro negrito que não fala do desconto, ou o ficheiro da imagem
    var img = (b.match(/<img[^>]*>/) || [''])[0], nome = texto((img.match(/\balt="([^"]*)"/) || [])[1]).replace(/ logo$/i, '').replace(/^Izodoro$/, 'Izidoro');
    if (!nome || nome.length > 45) nome = (corpo.match(/<strong>[\s\S]*?<\/strong>/g) || []).map(texto).filter(function (s) { return s && !/\d|descont|ofert/i.test(s); })[0]
      || ((img.match(/\bsrc="[^"]*\/([^"\/]+)\.\w+"/) || [])[1] || '').replace(/[-_]+/g, ' ').trim();
    if (!nome) return null;
    var minimo = (t.match(/(?:superior(?:es)? a|acima dos?) (\d+) ?€/) || [])[1], onde = lerOnde(t);
    if (onde === 'online' && /combustível|também n|presencia|quiosque|serviços de/i.test(t)) onde = '';
    var parcial = /primeir[ao] (encomenda|mensalidade|fatura|subscri)|(?<!cuidadosamente )selecionad|uma seleção|taxa de|minutos adicionais|lojas diferentes por dia|1ª classe|renting/i.test(t);
    return oferta({
      id: 'er:' + chaveLoja(nome) + ':' + chaveLoja(titulo), fonte: 'Edenred', loja: nome, camada: 'desconto', tipo: 'Desconto de utilizador',
      desconto: /\bdesde\b|\bpor \d|cartão combust/i.test(titulo) ? {} : lerDesconto(titulo), titulo: titulo, onde: onde, ambito: parcial ? 'selecionado' : 'geral',
      link: 'https://www.edenred.pt/programa-descontos-vantagens/',
      notas: (parcial ? 'Só em parte dos produtos ou serviços. ' : '') + (minimo ? 'Compras acima de ' + minimo + ' €. ' : '') + 'Para utilizadores do cartão Edenred. Condições na app MyEdenred.',
      imagem: imagem((img.match(/(https:[^" ,]+) 200w/) || img.match(/\bsrc="([^"]+)"/) || [])[1])
    });
  }).filter(Boolean);
}
module.exports = { EDENRED, lerEdenred, lerHappy, texto, chaveLoja, lerDesconto, lerOnde, dataIso, oferta, lerEnfermeiros, lerCartaoJovemMapa, lerCartaoJovemLista, lerCartaoJovemParceiro, lerBeruby, lerPicodiLojas, lerPicodiLoja, lerMbwayCashback, lerMbwayPromos, lerMbwayPromo };
