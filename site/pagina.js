(function () {
  var D, M, noMapa = false, LOJAS = [], atual = null, MAX = 60, limite = MAX, cat = '', CATDE = {};
  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function junto(s) { return norm(s).replace(/[^a-z0-9]+/g, ''); }
  /* Os dados vêm de sites: entram sempre como texto, nunca como HTML. */
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'texto') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) e.append(arguments[i]);
    return e;
  }
  function data(iso) { return iso.split('-').reverse().join('/'); }
  function valor(o) {
    if (!(o.valor > 0)) return '';
    var n = o.valor.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
    return (o.ate ? 'até ' : '') + n + (o.unidade === '€/L' ? ' €/L' : o.unidade);
  }

  function receber(d) {
    D = d;
    D.hoje = new Date().toLocaleDateString('sv-SE');
    Object.keys(D.categorias || {}).forEach(function (c) { D.categorias[c].forEach(function (k) { CATDE[k] = c; }); });
    var m = {};
    D.ofertas.forEach(function (o) { (m[o.chave] = m[o.chave] || []).push(o); });
    LOJAS = Object.keys(m).map(function (k) {
      var of = m[k], fontes = [];
      of.forEach(function (o) { if (fontes.indexOf(o.fonte) < 0) fontes.push(o.fonte); });
      var validas = of.filter(function (o) { return !Motor.expirada(o, D.hoje); });
      var fins = validas.map(function (o) { return o.validade; }).filter(Boolean).sort();
      var gratis = validas.filter(function (o) { return o.tipo === 'Grátis' || o.tipo === 'Fechado'; })[0];
      return { chave: k, gratis: gratis && gratis.tipo, terra: gratis && gratis.local, cat: CATDE[k] || 'Outras', fim: fins[0] || '', nome: nomeMelhor(of), ofertas: of, fontes: fontes, validas: validas.length, imagens: imagens(of),
        melhor: Motor.melhor(of, D.hoje),
        busca: norm(of.map(function (o) { return o.loja + ' ' + (o.categoria || '') + ' ' + (o.local || ''); }).join(' ') + ' ' + (CATDE[k] || '')) };
    }).filter(function (l) { return l.validas; });
    var fontes = {};
    D.ofertas.forEach(function (o) { fontes[o.fonte] = 1; });
    Object.keys(fontes).sort().forEach(function (f) { $('fonte').append(el('option', { value: f, texto: f })); });
    function dia(iso) { return iso ? new Date(iso).toLocaleDateString('pt-PT') : 'nunca'; }
    $('estado').replaceChildren.apply($('estado'), Object.keys(D.fontes).map(function (n) {
      var f = D.fontes[n];
      return el('li', { class: f.erro ? 'mau' : '', texto: n + ': ' + f.total + ' ofertas, lidas a ' + dia(f.ok) + (f.erro ? '. A última tentativa falhou: ' + f.erro : '') });
    }).concat(Object.keys(D.manuais || {}).map(function (n) {
      return el('li', { texto: n + ': ' + D.manuais[n].total + ' ofertas, lidas a ' + data(D.manuais[n].dia) });
    })));
    listar();
    if (location.hash === '#mapa') verMapa();
  }
  /* Entre "SAMSUNG", "samsung" e "Samsung", mostra a última. */
  function nomeMelhor(of) {
    var n = of.map(function (o) { return o.loja; });
    return n.filter(function (x) { return x !== x.toUpperCase() && x !== x.toLowerCase(); })[0] || n[0];
  }

  /* Logótipos, do site com os melhores para o pior. Se um não abrir, tenta-se o seguinte; sem nenhum, fica a inicial. */
  var LOGOS = ['MB WAY UP!', 'beruby', 'Picodi', 'Edenred', 'Cartão Jovem', 'Vodafone Happy', 'Ordem dos Enfermeiros', 'novobanco'];
  function ordemLogo(o) { var i = LOGOS.indexOf(o.fonte); return i < 0 ? LOGOS.length : i; }
  function imagens(of) {
    return of.filter(function (o) { return /^https:\/\//.test(o.imagem || ''); })
      .sort(function (a, b) { return ordemLogo(a) - ordemLogo(b); })
      .map(function (o) { return { url: o.imagem, fundo: o.fundo }; })
      .filter(function (x, i, t) { return t.findIndex(function (y) { return y.url === x.url; }) === i; });
  }
  function logo(l) {
    var caixa = el('span', { class: 'logo', 'aria-hidden': 'true' });
    function inicial() { caixa.className = 'logo letra'; caixa.textContent = (l.nome.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase(); }
    if (!l.imagens.length) { inicial(); return caixa; }
    var img = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror: function () {
      l.imagens.shift(); // não volta a tentar a que falhou
      if (l.imagens.length) mostra(); else inicial();
    } });
    function mostra() { caixa.className = 'logo' + (l.imagens[0].fundo ? ' ' + l.imagens[0].fundo : ''); img.src = l.imagens[0].url; }
    mostra();
    caixa.append(img);
    return caixa;
  }

  /* ---------- O galo ---------- */
  var FALAS = {
    '': 'Pagar o preço todo? Nem morto!', 'Moda': 'Mais uns sapatos? Ao menos com desconto.', 'Casa': 'O meu poleiro também precisava de obras.',
    'Tecnologia': 'O outro ainda trabalhava, não?', 'Saúde e beleza': 'Eu já nasci assim bonito. De graça.', 'Comer e beber': 'Tudo menos frango, combinado?',
    'Viagens': 'Vai, vai. Eu fico a guardar as moedas.', 'Desporto': 'Eu corro. Mas é das contas.', 'Cultura e lazer': 'Cantar às seis da manhã também é cultura.',
    'Crianças': 'Crescem depressa. Compra dois números acima.', 'Animais': 'Finalmente, uma secção a sério.', 'Carro e mota': 'Atravessar a estrada a pé é grátis.',
    'Formação': 'Aprendi a contar com moedas.', 'Serviços e finanças': 'Esta moeda não sai do meu bico.', 'Um pouco de tudo': 'Entraste para comprar uma coisa, não foi?',
    'Outras': 'Nem eu sei onde arrumar estas.'
  };
  /* A cor do valor na lista: quanto maior o desconto, mais forte. */
  function cor(v) { return v >= 30 ? 'n5' : v >= 20 ? 'n4' : v >= 10 ? 'n3' : v >= 5 ? 'n2' : 'n1'; }
  function falar(t) { if ($('fala').textContent !== t) $('fala').textContent = t; }

  function passa(l, q, qj) {
    var fonte = $('fonte').value;
    if (fonte && l.fontes.indexOf(fonte) < 0) return 0;
    if (!q) return 1;
    if (l.chave === qj) return 4;
    if (qj && l.chave.indexOf(qj) === 0) return 3;
    if (qj && l.chave.indexOf(qj) > 0) return 2;
    return q.split(/\s+/).every(function (w) { return l.busca.indexOf(w) >= 0; }) ? 1 : 0;
  }

  var ORDENS = {
    poupa: function () { return 0; },
    fim: function (a, b) { return (a.l.fim || '9') < (b.l.fim || '9') ? -1 : (a.l.fim || '9') > (b.l.fim || '9') ? 1 : 0; },
    nome: function (a, b) { return a.l.nome.localeCompare(b.l.nome, 'pt'); }
  };

  /* Lojas com desconto primeiro; as que só têm condições ou entrada grátis ficam no fim. */
  function porValor(a, b) {
    var x = !a.gratis && a.melhor, y = !b.gratis && b.melhor;
    return x && y ? Motor.comparar(x, y) : !!y - !!x;
  }

  function listar() {
    var q = norm($('q').value).trim(), qj = junto(q), ordem = $('ordem').value;
    var todas = LOJAS.map(function (l) { return { l: l, p: passa(l, q, qj) }; })
      .filter(function (x) { return x.p; });
    categorias(todas);
    var r = todas.filter(function (x) { return !cat || x.l.cat === cat; });
    // Se escreveste o nome certo de uma loja, ela fica em primeiro; o resto segue a ordem escolhida
    r.sort(function (a, b) { return (b.p === 4) - (a.p === 4) || (ordem === 'poupa' ? b.p - a.p : 0) || ORDENS[ordem](a, b) || porValor(a.l, b.l) || a.l.nome.localeCompare(b.l.nome, 'pt'); });
    $('info').textContent = !r.length ? 'Nada encontrado' : r.length.toLocaleString('pt-PT') + (r.length === 1 ? ' loja' : ' lojas');
    $('mais').hidden = r.length <= limite;
    if (!atual) falar(!r.length ? 'Nada. Experimenta só parte do nome, ou outra categoria.' : FALAS[cat] || FALAS['']);
    $('lista').replaceChildren.apply($('lista'), r.slice(0, limite).map(function (x) {
      var l = x.l;
      return el('li', {}, el('button', { type: 'button', class: 'loja', 'aria-pressed': String(atual === l), onclick: function () { abrir(l); } },
        logo(l), el('span', { class: 'quem' }, el('b', { texto: l.nome }), l.terra && el('small', { texto: l.terra }),
          ordem === 'fim' && l.fim && el('small', { texto: 'Uma oferta acaba a ' + data(l.fim) })),
        resumo(l)));
    }));
  }

  /* Os números contam o que há em cada categoria com a pesquisa e os filtros de agora. */
  function categorias(todas) {
    var n = {};
    todas.forEach(function (x) { n[x.l.cat] = (n[x.l.cat] || 0) + 1; });
    var nomes = [''].concat(Object.keys(D.categorias || {}));
    if ($('cats').children.length !== nomes.length) $('cats').replaceChildren.apply($('cats'), nomes.map(function (c) {
      return el('button', { type: 'button', class: 'cat', onclick: function () { cat = c; mudou(); } }, c || 'Tudo', ' ', el('span', {}));
    }));
    nomes.forEach(function (c, i) {
      var b = $('cats').children[i], k = c ? n[c] || 0 : todas.length;
      b.setAttribute('aria-pressed', String(cat === c)); b.lastChild.textContent = k.toLocaleString('pt-PT'); b.disabled = !k && cat !== c;
    });
  }

  /* Mudou a pesquisa, um filtro ou a ordem: volta ao início da lista. */
  function mudou() { if (!D) return; if (noMapa) { if (M) M.filtrar(); falar(FALAS[cat] || FALAS['']); return; } limite = MAX; if (atual) { posicao = 0; fechar(); } else listar(); }

  /* O desconto que aparece na lista. */
  function resumo(l) {
    if (l.gratis) return el('span', { class: 'num ' + (l.gratis === 'Grátis' ? 'n5' : 'n0') }, el('b', { texto: l.gratis }));
    var m = l.melhor;
    if (!m) return el('span', { class: 'num n0' }, el('i', { texto: 'Ver condições' }));
    var geral = m.ambito !== 'selecionado';
    return el('span', { class: 'num ' + (geral && m.unidade === '%' ? cor(m.valor) : 'n0') }, el('b', { texto: valor(m) }), !geral && el('i', { texto: 'Com condições' }));
  }

  function fechar() {
    atual = null; $('grelha').className = 'grelha'; $('talao').hidden = true; listar();
    scrollTo(0, posicao);
  }

  var posicao = 0;
  function abrir(l) {
    if (!atual) posicao = window.scrollY;
    atual = l;
    listar(); $('grelha').className = 'grelha aberta'; $('talao').hidden = false; mostrar();
    if (window.innerWidth < 860) $('talao').scrollIntoView({ block: 'start' });
  }

  /* Um título que só repete o valor ("10% de desconto") não é uma condição. */
  function repete(t) { return /^(cashback )?(até )?[\d.,]+ ?[%€]( de desconto| cashback)?$/i.test(t.trim()); }

  function fora(link, texto) { return el('a', { href: link, target: '_blank', rel: 'noopener noreferrer', texto: texto }); }

  function oferta(o) {
    var v = o.tipo === 'Grátis' ? 'Grátis' : valor(o);
    // O Picodi junta "| código promocional Loja" aos títulos: isso não é uma condição
    var titulo = o.titulo.split(/\s*\|\s*/).filter(function (t) { return !/^(código promocional|cupão|cupom)( |$)/i.test(t) && junto(t) !== o.chave; }).join(' · ') || o.titulo;
    var onde = [o.onde === 'online' ? 'Online' : o.onde === 'loja' ? 'Em loja' : '', norm(o.local) !== 'online' || !o.onde ? o.local : '', o.validade ? 'Até ' + data(o.validade) : ''].filter(Boolean).join(' · ');
    var ver = /\.pdf$/i.test(o.link || '') ? 'Ver condições' : 'Ver oferta';
    return el('li', { class: 'of' },
      el('h3', { class: v ? '' : 'semvalor', texto: v ? v + (o.tipo === 'Cashback' ? ' de cashback' : '') : titulo }),
      el('p', { class: 'fonte', texto: o.fonte }),
      v && !repete(titulo) && el('p', { texto: titulo }),
      o.notas && el('p', { texto: o.notas }),
      onde && el('p', { texto: onde }),
      o.credito && el('p', { class: 'credito' }, 'Foto recortada: ', fora(o.credito.link, o.credito.autor), ', ', fora(o.credito.licencaLink, o.credito.licenca)),
      o.codigo && el('button', { type: 'button', class: 'cod', title: 'Copiar código', texto: o.codigo, onclick: copiar }),
      /^https?:\/\//i.test(o.link || '') && el('a', { href: o.link, target: '_blank', rel: 'noopener noreferrer', 'aria-label': ver + ': ' + o.fonte, texto: ver }));
  }

  function ofertas(l) {
    return l.ofertas.filter(function (o) { return !Motor.expirada(o, D.hoje); })
      .sort(function (a, b) { return !(a.valor > 0) - !(b.valor > 0) || Motor.comparar(a, b) || 0; }).map(oferta);
  }
  function mostrar() {
    var lista = el('ul');
    ofertas(atual).forEach(function (o) { lista.append(o); });
    $('talao').replaceChildren(
      el('button', { type: 'button', class: 'b voltar', texto: 'Voltar à lista', onclick: fechar }),
      el('div', { class: 'titulo' }, logo(atual), el('h2', { texto: atual.nome })), lista);
    $('talao').scrollTop = 0;
  }

  function copiar(e) {
    var b = e.currentTarget, c = b.textContent;
    function feito(t) { b.textContent = t; setTimeout(function () { b.textContent = c; }, 1200); }
    if (!navigator.clipboard) return feito('Copia à mão: ' + c);
    navigator.clipboard.writeText(c).then(function () { feito('Copiado'); }, function () { feito('Copia à mão: ' + c); });
  }

  /* ---------- Lista ou mapa ---------- */
  function vista(mapa) {
    noMapa = mapa;
    document.body.className = mapa ? 'com-mapa' : '';
    $('vista').hidden = !mapa; $('grelha').hidden = mapa;
    $('ver-mapa').setAttribute('aria-pressed', String(mapa)); $('ver-lista').setAttribute('aria-pressed', String(!mapa));
    $('q').placeholder = mapa ? 'Loja, museu ou terra' : 'Loja, marca ou categoria';
    history.replaceState(null, '', mapa ? '#mapa' : location.pathname + location.search);
  }
  function verLista() { vista(false); mudou(); }
  function verMapa() {
    if (!D || noMapa) return;
    if (atual) { posicao = 0; fechar(); }
    vista(true); scrollTo(0, 0);
    if (M) { M.ajustar(); M.filtrar(); return; }
    $('info').textContent = 'A abrir o mapa…';
    var m = window.Mapa({ el: el, norm: norm, passa: passa, valor: valor, cor: cor, logo: logo, ofertas: ofertas, porValor: porValor, categorias: categorias, verLista: verLista,
      lojas: function () { return LOJAS; }, hoje: function () { return D.hoje; }, cat: function () { return cat; },
      info: function (t) { $('info').textContent = t; }, estreito: function () { return window.innerWidth < 900; } });
    m.carregar().then(function () { M = m; if (noMapa) M.filtrar(); }).catch(function (e) {
      verLista(); $('info').textContent = 'Não consegui abrir o mapa (' + e.message + ').';
    });
  }

  var espera;
  $('q').addEventListener('input', function () { clearTimeout(espera); espera = setTimeout(mudou, 120); });
  ['fonte', 'ordem'].forEach(function (id) { $(id).addEventListener('change', mudou); });
  $('ver-lista').addEventListener('click', function () { if (noMapa) verLista(); });
  $('ver-mapa').addEventListener('click', verMapa);
  $('mais').addEventListener('click', function () { limite += MAX; listar(); });
  fetch('dados.json', { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('erro ' + r.status);
    return r.json();
  }).then(receber).catch(function (e) {
    $('info').textContent = 'Não consegui abrir as ofertas (' + e.message + '). Recarrega a página.';
  });
})();
