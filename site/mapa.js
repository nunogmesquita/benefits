/* A vista de mapa. Só carrega o Leaflet e as moradas (mapa.json) quando se abre pela primeira vez. */
window.Mapa = function (P) {
  var el = P.el, L, mapa, SITIOS = [], marcas = {}, grupos = {}, aberta = null, sitio = null, limite = 60, eu = null, aqui = null, lido = '';
  var ZONAS = { 'Continente': [[36.95, -9.55], [42.16, -6.18]], 'Madeira': [[32.6, -17.3], [33.12, -16.25]], 'Açores': [[36.9, -31.3], [39.75, -25]] };
  function $(id) { return document.getElementById(id); }

  function carregar() {
    var css = el('link', { rel: 'stylesheet', href: 'leaflet/leaflet.css' });
    document.head.insertBefore(css, document.querySelector('link[href="estilo.css"]'));
    return Promise.all([
      new Promise(function (ok, mal) { document.head.append(el('script', { src: 'leaflet/leaflet.js', onload: ok, onerror: function () { mal(new Error('o mapa não carregou')); } })); }),
      fetch('mapa.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('erro ' + r.status); return r.json(); })
    ]).then(function (r) {
      L = window.L; lido = r[1].lido;
      juntar(r[1].lojas); montar();
    });
  }

  /* Cada loja com morada fica com os seus pontos e o desconto que vale na loja física. */
  function juntar(moradas) {
    P.lojas().forEach(function (l) {
      var m = moradas[l.chave];
      if (!m) return;
      var emLoja = l.ofertas.filter(function (o) { return o.onde !== 'online'; });
      var s = { l: l, museu: !!l.gratis, online: !emLoja.some(function (o) { return !Motor.expirada(o, P.hoje()); }), melhor: Motor.melhor(emLoja, P.hoje()) };
      s.pontos = m.map(function (p, i) { return { s: s, lat: p[0], lon: p[1], m: p[2], id: l.chave + '|' + i, busca: P.norm(p[2]) }; });
      SITIOS.push(s);
    });
  }

  function montar() {
    var calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mapa = L.map('mapa', { zoomControl: false, attributionControl: false, minZoom: 5, maxZoom: 19, zoomSnap: 0.5, zoomAnimation: !calmo, fadeAnimation: !calmo, markerZoomAnimation: !calmo });
    // O OpenStreetMap pede o nome à vista e que se saiba de que página vêm os pedidos
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(mapa);
    L.control.attribution({ prefix: false }).addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>').addTo(mapa);
    mapa.fitBounds(ZONAS.Continente);
    mapa.on('moveend', desenhar);
    new ResizeObserver(function () { mapa.invalidateSize({ pan: false }); }).observe($('mapa'));
    $('zonas').replaceChildren.apply($('zonas'), Object.keys(ZONAS).map(function (z) {
      return el('button', { type: 'button', class: 'b', texto: z, onclick: function () { mapa.fitBounds(ZONAS[z]); } });
    }));
    $('mais-perto').addEventListener('click', function () { mapa.zoomIn(); });
    $('mais-longe').addEventListener('click', function () { mapa.zoomOut(); });
    $('ver-tudo').addEventListener('click', function () { enquadrar(filtrados().pontos); });
    $('perto').addEventListener('click', localizar);
    $('folha').addEventListener('click', function () { folha($('sitios').className !== 'alta'); });
    ['v-lojas', 'v-museus', 'v-online'].forEach(function (id) { $(id).addEventListener('change', filtrar); });
  }

  function folha(alta) { $('sitios').className = alta ? 'alta' : ''; $('folha').textContent = alta ? 'Ver o mapa' : 'Ver mais lista'; }

  /* ---------- O que passa na pesquisa e nos filtros ---------- */
  function filtrados() {
    var q = P.norm($('q').value).trim(), qj = q.replace(/[^a-z0-9]+/g, ''), pal = q.split(/\s+/), pontos = [], lojas = [], cat = P.cat();
    SITIOS.forEach(function (s) {
      if (!$(s.museu ? 'v-museus' : 'v-lojas').checked || s.online && !$('v-online').checked) return;
      var p = P.passa(s.l, q, qj), pts = s.pontos;
      if (!p) {
        if (!q || !P.passa(s.l, '', '')) return;
        // Procurou uma terra ou uma rua: ficam só as moradas de lá
        pts = pts.filter(function (x) { return pal.every(function (w) { return x.busca.indexOf(w) >= 0 || s.l.busca.indexOf(w) >= 0; }); });
        if (!pts.length) return;
      }
      lojas.push({ l: s.l, p: p });
      if (!cat || s.l.cat === cat) pontos.push.apply(pontos, pts);
    });
    return { lojas: lojas, pontos: pontos };
  }

  function dentro(p, b) { return p.lat >= b.getSouth() && p.lat <= b.getNorth() && p.lon >= b.getWest() && p.lon <= b.getEast(); }
  function enquadrar(pts, max) {
    if (!pts.length) return;
    // Sem as ilhas, se também houver sítios no continente: senão fica quase só mar
    var c = pts.filter(function (p) { return p.lon > -10; });
    mapa.fitBounds(L.latLngBounds((c.length ? c : pts).map(function (p) { return [p.lat, p.lon]; })), { padding: [50, 60], maxZoom: max || 16 });
  }

  var F, procurado = '';
  function filtrar() {
    if (!mapa) return;
    aberta = null; sitio = null; aqui = null; limite = 60;
    F = filtrados();
    P.categorias(F.lojas);
    var n = new Set(F.pontos.map(function (p) { return p.s; })).size;
    P.info(!n ? 'Nada encontrado no mapa' : n.toLocaleString('pt-PT') + (n === 1 ? ' loja' : ' lojas') + ' em ' + F.pontos.length.toLocaleString('pt-PT') + (F.pontos.length === 1 ? ' morada' : ' moradas'));
    grupos = {};
    // Pesquisa nova: se nada estiver à vista, ou se couber tudo mais de perto, o mapa vai lá
    var b = mapa.getBounds(), q = $('q').value.trim(), v = F.pontos.filter(function (p) { return dentro(p, b); }).length;
    if (q && q !== procurado && F.pontos.length && (!v || v === F.pontos.length)) enquadrar(F.pontos);
    procurado = q;
    desenhar();
  }

  /* ---------- Marcas ---------- */
  function rotulo(s) { return s.online ? 'Online' : s.museu ? s.l.gratis : s.melhor ? P.valor(s.melhor) : 'Ver'; }
  function classe(s) {
    if (s.online) return 'on';
    if (s.museu) return s.l.gratis === 'Grátis' ? 'n5' : 'n0';
    return s.melhor && s.melhor.unidade === '%' && s.melhor.ambito !== 'selecionado' ? P.cor(s.melhor.valor) : 'n0';
  }
  function curto(n) {
    n = n.replace(/^(Casa-)?Museu Nacional (d[aeo]s? )?/, '').replace(/^Mosteiro d[aeo]s? /, '').replace(/ \(.*\)$/, '');
    return n.length > 19 ? n.slice(0, 18).trim() + '…' : n;
  }

  /* Junta em quadrados do mundo, não do ecrã: assim os grupos não mudam quando se arrasta. */
  function agrupar(z) {
    var chave = z + (aberta ? aberta.l.chave : '');
    if (grupos[chave]) return grupos[chave];
    var nomes = z >= 17, cw = nomes ? 160 : 60, ch = nomes ? 46 : 48, caixas = {}, r = [];
    (aberta ? aberta.pontos : F.pontos).forEach(function (p) {
      var w = mapa.project([p.lat, p.lon], z), k = Math.floor(w.x / cw) + ',' + Math.floor(w.y / ch);
      var g = caixas[k] || (caixas[k] = { x: 0, y: 0, pts: [] });
      g.x += w.x; g.y += w.y; g.pts.push(p);
    });
    Object.keys(caixas).map(function (k) { var g = caixas[k]; g.x /= g.pts.length; g.y /= g.pts.length; return g; })
      .sort(function (a, b) { return b.pts.length - a.pts.length; })
      .forEach(function (g) {
        var perto = r.filter(function (o) { return Math.abs(o.x - g.x) < cw * 0.8 && Math.abs(o.y - g.y) < ch * 0.8; })[0];
        if (perto) perto.pts = perto.pts.concat(g.pts); else r.push(g);
      });
    r.forEach(function (g) { g.nomes = nomes; g.ll = g.pts.length === 1 ? L.latLng(g.pts[0].lat, g.pts[0].lon) : mapa.unproject([g.x, g.y], z); });
    return (grupos[chave] = r);
  }

  function marca(g) {
    var p = g.pts[0], n = g.pts.length, caixa, tam, texto;
    if (n > 1) {
      tam = n < 10 ? 40 : n < 100 ? 48 : n < 1000 ? 56 : 66;
      texto = n + ' sítios. Aproximar';
      caixa = el('span', { class: 'bola', texto: n.toLocaleString('pt-PT') });
    } else {
      texto = p.s.l.nome + ', ' + rotulo(p.s) + (p.m ? ', ' + p.m : '');
      caixa = el('span', { class: 'pino' }, el('b', { class: classe(p.s), texto: rotulo(p.s) }), g.nomes && el('span', { texto: curto(p.s.l.nome) }));
    }
    var m = L.marker(g.ll, { icon: L.divIcon({ html: caixa, className: n > 1 ? 'grupo' : 'marca', iconSize: n > 1 ? [tam, tam] : [0, 0] }), title: n > 1 ? '' : p.s.l.nome, riseOnHover: true, zIndexOffset: n > 1 ? 0 : 500 });
    m.on('click', function () { if (n > 1) entrar(g); else abrir(p.s, p); });
    m.on('add', function () { m.getElement().setAttribute('aria-label', texto); });
    return m;
  }

  /* Um grupo abre-se aproximando; se estiver tudo no mesmo sítio (um centro comercial), mostra a lista. */
  function entrar(g) {
    var b = L.latLngBounds(g.pts.map(function (p) { return [p.lat, p.lon]; }));
    if (mapa.getZoom() >= 18 || b.getNorthEast().distanceTo(b.getSouthWest()) < 60) {
      if (aberta) return;
      sitio = g.pts; limite = 60; painel(); if (P.estreito()) folha(true); return;
    }
    mapa.fitBounds(b, { padding: [60, 70], maxZoom: 19 });
  }

  function desenhar() {
    if (!F) return;
    var z = mapa.getZoom(), b = mapa.getBounds().pad(0.15), novas = {};
    agrupar(z).forEach(function (g) { if (b.contains(g.ll)) novas[z + '|' + g.pts[0].id + '|' + g.pts.length + (aberta ? '!' : '')] = g; });
    Object.keys(marcas).forEach(function (k) { if (!novas[k]) { marcas[k].remove(); delete marcas[k]; } });
    Object.keys(novas).forEach(function (k) { if (!marcas[k]) marcas[k] = marca(novas[k]).addTo(mapa); });
    if (!aberta && !sitio) painel();
  }

  /* ---------- O painel ao lado ---------- */
  function abrir(s, p) {
    aberta = s; aqui = p || null; folha(false);
    if (!p) {
      var c = mapa.getCenter(), b = mapa.getBounds();
      if (s.pontos.length === 1) mapa.setView([s.pontos[0].lat, s.pontos[0].lon], Math.max(mapa.getZoom(), 15));
      else if (!s.pontos.some(function (x) { return dentro(x, b); })) enquadrar(s.pontos.slice().sort(function (x, y) { return c.distanceTo([x.lat, x.lon]) - c.distanceTo([y.lat, y.lon]); }).slice(0, 4));
    }
    else if (!dentro(p, mapa.getBounds())) mapa.panTo([p.lat, p.lon]);
    desenhar(); painel(); $('sitios').scrollTop = 0;
  }
  function voltar() { aberta = null; sitio = null; aqui = null; desenhar(); painel(); }

  function linha(s, pts) {
    return el('li', {}, el('button', { type: 'button', class: 'loja', onclick: function () { abrir(s, pts.length === 1 ? pts[0] : null); } },
      P.logo(s.l), el('span', { class: 'quem' }, el('b', { texto: s.l.nome }), el('small', { texto: pts.length === 1 ? pts[0].m : pts.length + ' moradas nesta zona' })),
      el('span', { class: 'num ' + classe(s) }, el('b', { texto: rotulo(s) }))));
  }

  function painel() {
    if (aberta) return ficha();
    var b = mapa.getBounds(), por = new Map();
    (sitio || F.pontos).forEach(function (p) { if (sitio || dentro(p, b)) { if (!por.has(p.s)) por.set(p.s, []); por.get(p.s).push(p); } });
    var lista = Array.from(por.keys()).sort(function (a, c) { return a.online - c.online || P.porValor({ gratis: a.l.gratis, melhor: a.melhor }, { gratis: c.l.gratis, melhor: c.melhor }) || a.l.nome.localeCompare(c.l.nome, 'pt'); });
    var n = lista.length, fora = P.lojas().length - SITIOS.length;
    $('painel').replaceChildren.apply($('painel'), [
      sitio && el('button', { type: 'button', class: 'b', texto: 'Voltar à zona', onclick: voltar }),
      el('h2', { texto: n.toLocaleString('pt-PT') + (n === 1 ? ' loja ' : ' lojas ') + (sitio ? 'neste sítio' : 'nesta zona') }),
      !n && el('p', { class: 'nota', texto: 'Nada nesta zona. Afasta o mapa ou experimenta outra categoria.' }),
      el('ul', { class: 'lojas' })
    ].filter(Boolean));
    var ul = $('painel').querySelector('ul');
    lista.slice(0, limite).forEach(function (s) { ul.append(linha(s, por.get(s))); });
    if (n > limite) $('painel').append(el('button', { type: 'button', class: 'b', texto: 'Mostrar mais', onclick: function () { limite += 60; painel(); } }));
    if (!sitio) $('painel').append(el('p', { class: 'nota' }, fora.toLocaleString('pt-PT') + ' lojas só vendem online ou não têm morada conhecida, por isso não aparecem aqui. ',
      el('button', { type: 'button', class: 'liga', texto: 'Ver na lista', onclick: P.verLista }), ' Moradas lidas a ' + lido.split('-').reverse().join('/') + '.'));
  }

  function distancia(m) { return m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toLocaleString('pt-PT', { maximumFractionDigits: m < 9500 ? 1 : 0 }) + ' km'; }

  function ficha() {
    var s = aberta, de = aqui ? L.latLng(aqui.lat, aqui.lon) : eu || mapa.getCenter();
    var perto = s.pontos.map(function (p) { return { p: p, d: de.distanceTo([p.lat, p.lon]) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 4);
    var ofertas = el('ul');
    P.ofertas(s.l).forEach(function (o) { ofertas.append(o); });
    var n = s.pontos.length;
    $('painel').replaceChildren(
      el('button', { type: 'button', class: 'b', texto: 'Voltar à zona', onclick: voltar }),
      el('div', { class: 'titulo' }, P.logo(s.l), el('h2', { texto: s.l.nome })),
      s.online ? el('p', { class: 'nota', texto: 'Este desconto é só para compras online. Nas lojas do mapa não conta.' }) : '',
      el('h3', { texto: n === 1 ? 'Morada' : n.toLocaleString('pt-PT') + ' moradas' }),
      el('ul', { class: 'moradas' }));
    var ul = $('painel').querySelector('.moradas');
    perto.forEach(function (x) {
      ul.append(el('li', {}, el('button', { type: 'button', texto: (x.p.m || 'Ver no mapa') + (eu ? ' (a ' + distancia(eu.distanceTo([x.p.lat, x.p.lon])) + ')' : ''), onclick: function () { mapa.setView([x.p.lat, x.p.lon], Math.max(mapa.getZoom(), 16)); folha(false); } }),
        el('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + x.p.lat + ',' + x.p.lon, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Como chegar: ' + (x.p.m || s.l.nome), texto: 'Como chegar' })));
    });
    if (n > 4) $('painel').append(el('p', { class: 'pequena', texto: 'Estas são as mais perto. As outras estão marcadas no mapa.' }));
    $('painel').append(el('h3', { texto: 'Ofertas' }), ofertas);
  }

  /* ---------- Perto de mim: a localização fica no browser, não vai para lado nenhum ---------- */
  var ponto;
  function localizar() {
    if (!navigator.geolocation) return P.info('Este browser não diz onde estás.');
    P.info('A ver onde estás…');
    navigator.geolocation.getCurrentPosition(function (r) {
      eu = L.latLng(r.coords.latitude, r.coords.longitude);
      if (ponto) ponto.remove();
      ponto = L.marker(eu, { icon: L.divIcon({ className: 'eu', iconSize: [22, 22] }), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(mapa);
      aberta = null; sitio = null;
      mapa.setView(eu, 14); filtrar();
    }, function (e) {
      P.info(e.code === 1 ? 'Não deixaste ver onde estás. Muda isso nas definições do browser.' : 'Não consegui ver onde estás.');
    }, { timeout: 15000, maximumAge: 60000 });
  }

  return { carregar: carregar, filtrar: filtrar, voltar: voltar, ajustar: function () { if (mapa) mapa.invalidateSize({ pan: false }); } };
};
