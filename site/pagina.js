(function () {
  var D, LOJAS = [], atual = null, escolhidas = {}, preco = 100, canal = '', MAX = 60, limite = MAX, cat = '', CATDE = {};
  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function junto(s) { return norm(s).replace(/[^a-z0-9]+/g, ''); }
  function eur(n) { return n.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' }); }
  function pct(n) { return (Math.round(n * 10) / 10).toLocaleString('pt-PT') + '%'; }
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
  function valor(o) {
    if (!(o.valor > 0)) return '';
    var n = o.valor.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
    return (o.ate ? 'até ' : '') + n + (o.unidade === '€/L' ? ' €/L' : o.unidade);
  }

  /* O que marcas como testado fica guardado neste aparelho. */
  function lerTestes() { try { return JSON.parse(localStorage.getItem('testes')) || []; } catch (e) { return []; } }

  function receber(d) {
    D = d;
    D.hoje = new Date().toLocaleDateString('sv-SE');
    D.testes = lerTestes();
    Object.keys(D.categorias || {}).forEach(function (c) { D.categorias[c].forEach(function (k) { CATDE[k] = c; }); });
    var m = {};
    D.ofertas.forEach(function (o) { (m[o.chave] = m[o.chave] || []).push(o); });
    LOJAS = Object.keys(m).map(function (k) {
      var of = m[k], fontes = [];
      of.forEach(function (o) { if (fontes.indexOf(o.fonte) < 0) fontes.push(o.fonte); });
      var validas = of.filter(function (o) { return !Motor.expirada(o, D.hoje); });
      var fins = validas.map(function (o) { return o.validade; }).filter(Boolean).sort();
      var gratis = validas.filter(function (o) { return o.tipo === 'Grátis' || o.tipo === 'Fechado'; })[0];
      return { chave: k, gratis: gratis && gratis.tipo, terra: gratis && gratis.local, cat: CATDE[k] || 'Outras', fim: fins[0] || '', nome: nomeMelhor(of), ofertas: of, fontes: fontes, validas: validas.length,
        melhor: Motor.melhor(of, { hoje: D.hoje, testes: D.testes }),
        busca: norm(of.map(function (o) { return o.loja + ' ' + (o.categoria || '') + ' ' + (o.local || ''); }).join(' ') + ' ' + (CATDE[k] || '')) };
    }).filter(function (l) { return l.validas; });
    var fontes = {};
    D.ofertas.forEach(function (o) { fontes[o.fonte] = 1; });
    Object.keys(fontes).sort().forEach(function (f) { $('fonte').append(el('option', { value: f, texto: f })); });
    function dia(iso) { return iso ? new Date(iso).toLocaleDateString('pt-PT') : 'nunca'; }
    $('estado').replaceChildren.apply($('estado'), Object.keys(D.fontes).map(function (n) {
      var f = D.fontes[n];
      return el('li', { class: f.erro ? 'mau' : '', texto: n + ': ' + f.total + ' ofertas, lidas a ' + dia(f.ok) + (f.erro ? '. A última tentativa falhou: ' + f.erro : '') });
    }));
    listar();
  }
  /* Entre "SAMSUNG", "samsung" e "Samsung", mostra a última. */
  function nomeMelhor(of) {
    var n = of.map(function (o) { return o.loja; });
    return n.filter(function (x) { return x !== x.toUpperCase() && x !== x.toLowerCase(); })[0] || n[0];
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
  var NIVEIS = [
    [30, 'n5', 'Assalto à loja', 'Isto ainda é legal?'], [20, 'n4', 'Quase dado', 'Corre antes que se arrependam!'],
    [10, 'n3', 'Bela pechincha', 'Assim vale a pena sair do poleiro.'], [5, 'n2', 'Já dá p’ró café', 'Não é muito, mas é nosso.'],
    [0, 'n1', 'Trocos', 'Grão a grão enche a galinha o papo.']
  ];
  function nivel(v) { return NIVEIS.filter(function (n) { return v >= n[0]; })[0]; }
  function falar(t) { if ($('fala').textContent !== t) $('fala').textContent = t; }
  function cafes(poupa) {
    var n = Math.floor(poupa + 1e-9);
    return n < 1 ? 'Não chega para um café. Mas é teu.' : n === 1 ? 'Dá para um café. Sem nata.'
      : 'Dá para ' + n.toLocaleString('pt-PT') + ' cafés a 1 €. ' + (n < 10 ? 'Convida alguém.' : n < 50 ? 'Pagas tu a próxima rodada.' : 'Não os bebas todos hoje.');
  }

  function passa(l, q, qj) {
    var fonte = $('fonte').value;
    if (fonte && l.fontes.indexOf(fonte) < 0) return 0;
    if ($('combo').checked && !(l.melhor && l.melhor.lista.length > 1)) return 0;
    if (!q) return 1;
    if (l.chave === qj) return 4;
    if (qj && l.chave.indexOf(qj) === 0) return 3;
    if (qj && l.chave.indexOf(qj) > 0) return 2;
    return q.split(/\s+/).every(function (w) { return l.busca.indexOf(w) >= 0; }) ? 1 : 0;
  }

  var ORDENS = {
    poupa: function () { return 0; },
    combo: function (a, b) { return b.n - a.n; },
    fim: function (a, b) { return (a.l.fim || '9') < (b.l.fim || '9') ? -1 : (a.l.fim || '9') > (b.l.fim || '9') ? 1 : 0; },
    nome: function (a, b) { return a.l.nome.localeCompare(b.l.nome, 'pt'); }
  };

  function listar() {
    var q = norm($('q').value).trim(), qj = junto(q), ordem = $('ordem').value;
    var todas = LOJAS.map(function (l) { return { l: l, p: passa(l, q, qj), n: l.melhor ? l.melhor.lista.length : 0, v: l.melhor && !l.gratis ? l.melhor.poupa : 0, ate: !!l.melhor && l.melhor.lista.some(function (o) { return o.ate; }) }; })
      .filter(function (x) { return x.p; });
    categorias(todas);
    var r = todas.filter(function (x) { return !cat || x.l.cat === cat; });
    // Se escreveste o nome certo de uma loja, ela fica em primeiro; o resto segue a ordem escolhida
    r.sort(function (a, b) { return (b.p === 4) - (a.p === 4) || (ordem === 'poupa' ? b.p - a.p : 0) || ORDENS[ordem](a, b) || b.v - a.v || a.ate - b.ate || a.l.nome.localeCompare(b.l.nome, 'pt'); });
    $('info').textContent = !r.length ? 'Nada encontrado' : r.length.toLocaleString('pt-PT') + (r.length === 1 ? ' loja' : ' lojas');
    $('mais').hidden = r.length <= limite;
    if (!atual) falar(!r.length ? 'Nada. Experimenta só parte do nome, ou outra categoria.' : FALAS[cat] || FALAS['']);
    $('lista').replaceChildren.apply($('lista'), r.slice(0, limite).map(function (x) {
      var l = x.l, m = l.melhor, ate = m && m.lista.some(function (o) { return o.ate; });
      return el('li', {}, el('button', { type: 'button', class: 'loja', 'aria-pressed': String(atual === l), onclick: function () { abrir(l); } },
        el('span', { class: 'quem' }, el('b', { texto: l.nome }), el('small', { texto: l.cat + ' · ' + (l.terra || l.fontes.join(', ')) }),
          m && m.lista.length > 1 && el('strong', { texto: 'Combo de ' + m.lista.length }),
          ordem === 'fim' && l.fim && el('strong', { texto: 'Uma oferta acaba a ' + l.fim.split('-').reverse().join('/') })),
        m && !l.gratis ? el('span', { class: 'num ' + nivel(m.poupa)[1] }, el('b', { texto: (ate ? 'até ' : '') + pct(m.poupa) }), el('i', { texto: nivel(m.poupa)[2] })) : semConta(l)));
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
  function mudou() { if (!D) return; limite = MAX; if (atual) { posicao = 0; fechar(); } else listar(); }

  /* Sem percentagem para a loja toda: mostra o valor em € ou €/L, se houver. */
  function semConta(l) {
    if (l.gratis) return el('span', { class: 'num ' + (l.gratis === 'Grátis' ? 'n5' : 'n0') }, el('b', { texto: l.gratis }), el('i', { texto: l.gratis === 'Grátis' ? '52 dias por ano' : 'Em obras' }));
    var o = l.ofertas.filter(function (x) { return x.valor > 0 && !Motor.expirada(x, D.hoje); })[0];
    return el('span', { class: 'num n0' }, o && el('b', { texto: valor(o) }), el('i', { texto: o ? 'Vê as condições' : 'Condições especiais' }));
  }

  function fechar() {
    atual = null; $('grelha').className = 'grelha'; $('talao').hidden = true; listar();
    scrollTo(0, posicao);
  }

  var posicao = 0;
  function abrir(l) {
    if (!atual) posicao = window.scrollY;
    atual = l; canal = ''; sugerir('provavel');
    listar(); $('grelha').className = 'grelha aberta'; $('talao').hidden = false; mostrar();
    if (window.innerWidth < 860) $('talao').scrollIntoView({ block: 'start' });
  }
  function sugerir(aceitar) {
    var m = Motor.melhor(atual.ofertas, { hoje: D.hoje, testes: D.testes, canal: canal, aceitar: aceitar });
    escolhidas = {};
    if (m) m.lista.forEach(function (o) { escolhidas[o.id] = 1; });
    return m;
  }

  function conta() {
    var lista = atual.ofertas.filter(function (o) { return escolhidas[o.id]; });
    var c = Motor.calcular(lista, preco), a = Motor.avaliar(lista, D.testes);
    var t = el('div', { class: 'conta' }, el('div', {}, el('span', { texto: 'Preço' }), el('span', { texto: eur(preco) })));
    c.passos.filter(function (p) { return !Motor.ehCashback(p.o); }).forEach(function (p) {
      t.append(el('div', { class: 'menos' }, el('span', { texto: p.o.fonte + ', ' + valor(p.o) }), el('span', { texto: '−' + eur(p.valor) })));
    });
    if (c.volta) t.append(el('div', {}, el('span', { texto: 'Pagas na loja' }), el('span', { texto: eur(c.pago) })));
    c.passos.filter(function (p) { return Motor.ehCashback(p.o); }).forEach(function (p) {
      t.append(el('div', { class: 'mais' }, el('span', { texto: 'Recebes de volta: ' + p.o.fonte + ', ' + valor(p.o) }), el('span', { texto: '−' + eur(p.valor) })));
    });
    t.append(el('div', { class: 'fim' }, el('span', { texto: 'Fica por' }), el('span', { texto: eur(c.final) })));

    var poupa = preco - c.final;
    if (lista.length && preco > 0) falar(a.r === 'nao' ? 'Isso junto? Nem eu tenho lata para tanto.' : nivel(poupa / preco * 100)[3]);
    else falar('Só vejo letras pequenas. Lê as condições.');
    var j = el('div', { class: 'juizo ' + a.r });
    if (lista.length && a.r !== 'nao') j.append(el('p', { class: 'cafes', texto: cafes(poupa) }));
    if (lista.length > 1) {
      j.append(el('p', {}, el('strong', { texto: { sim: 'Pode juntar-se.', provavel: 'Deve dar para juntar.', incerto: 'Pode não funcionar.', nao: 'Não dá para juntar.' }[a.r] })));
      a.avisos.filter(function (x) { return x.r === a.r; })
        .map(function (x) { return [x.a.fonte, x.b.fonte].sort().join(' + ') + ': ' + x.porque + '.'; })
        .filter(function (t, i, l) { return l.indexOf(t) === i; }).slice(0, 3).forEach(function (t) { j.append(el('p', { texto: t })); });
      var diferentes = lista.length === 2 && lista[0].fonte !== lista[1].fonte;
      if (diferentes && a.r !== 'nao') j.append(el('div', { class: 'teste' },
        el('button', { type: 'button', class: 'b', texto: 'Testei e funcionou', onclick: function () { testar(lista, true); } }),
        el('button', { type: 'button', class: 'b', texto: 'Não funcionou', onclick: function () { testar(lista, false); } })));
    }
    if (lista.some(function (o) { return o.ate; })) j.append(el('p', { texto: 'Há valores "até": a conta usa o máximo, na prática pode ser menos.' }));
    return el('div', {}, t, j);
  }

  function testar(lista, ok) {
    D.testes.push({ chave: atual.chave, a: lista[0].fonte, b: lista[1].fonte, ok: ok });
    try { localStorage.setItem('testes', JSON.stringify(D.testes)); }
    catch (e) { $('info').textContent = 'O browser não deixou guardar; vale só até fechares a página.'; }
    atual.melhor = Motor.melhor(atual.ofertas, { hoje: D.hoje, testes: D.testes });
    if (!ok) sugerir('provavel');
    listar(); mostrar();
  }

  function mostrar() {
    var seguro = Motor.melhor(atual.ofertas, { hoje: D.hoje, testes: D.testes, canal: canal });
    var maximo = Motor.melhor(atual.ofertas, { hoje: D.hoje, testes: D.testes, canal: canal, aceitar: 'incerto' });
    var zona = el('div', {}, conta());
    function refazer() { zona.replaceChildren(conta()); }
    var canais = el('fieldset', { 'aria-label': 'Onde vais comprar' });
    [['', 'Tanto faz'], ['online', 'Online'], ['loja', 'Em loja']].forEach(function (c) {
      canais.append(el('label', {}, el('input', { type: 'radio', name: 'canal', value: c[0], checked: canal === c[0], onchange: function () { canal = c[0]; sugerir('provavel'); mostrar(); } }), c[1]));
    });
    var ofertas = el('div');
    atual.ofertas.filter(function (o) { return !canal || !o.onde || o.onde === canal; })
      .sort(function (a, b) { return Motor.expirada(a, D.hoje) - Motor.expirada(b, D.hoje) || (b.unidade === '%' ? b.valor || 0 : 0) - (a.unidade === '%' ? a.valor || 0 : 0); })
      .forEach(function (o) {
        var velha = Motor.expirada(o, D.hoje), id = 'o-' + o.id.replace(/[^\w-]/g, '_');
        var conta1 = o.valor > 0 && (o.unidade === '%' || o.unidade === '€') && !velha;
        var det = [o.titulo !== valor(o) ? o.titulo : '', o.local, o.onde === 'online' ? 'Online' : o.onde === 'loja' ? 'Em loja' : '',
          o.validade ? (velha ? 'Expirou a ' : 'Até ') + o.validade.split('-').reverse().join('/') : ''].filter(Boolean).join(' · ');
        ofertas.append(el('div', { class: 'of' + (velha ? ' velha' : '') },
          el('input', { type: 'checkbox', id: id, checked: !!escolhidas[o.id], disabled: !conta1, onchange: function (e) { if (e.target.checked) escolhidas[o.id] = 1; else delete escolhidas[o.id]; refazer(); } }),
          el('div', {}, el('label', { for: id, texto: o.fonte + (valor(o) ? ', ' + valor(o) : '') }),
            det && el('p', { texto: det }), o.notas && el('p', { texto: o.notas }),
            el('p', {}, o.codigo && el('button', { type: 'button', class: 'cod', title: 'Copiar código', texto: o.codigo, onclick: copiar }), o.codigo && ' ',
              /^https?:\/\//i.test(o.link || '') && el('a', { href: o.link, target: '_blank', rel: 'noopener noreferrer', texto: 'Abrir' })))));
      });
    $('talao').replaceChildren(
      el('button', { type: 'button', class: 'b voltar', texto: 'Voltar à lista', onclick: fechar }),
      el('h2', { texto: atual.nome }),
      el('div', { class: 'linha1' }, el('label', {}, 'Preço (€)', el('input', { id: 'preco', type: 'number', min: 0, step: '0.01', inputmode: 'decimal', value: preco, oninput: function (e) { preco = Math.max(0, Number(e.target.value) || 0); refazer(); } })), canais),
      zona,
      maximo && (!seguro || maximo.poupa > seguro.poupa + 0.05) ? el('button', { type: 'button', class: 'b arriscar', texto: 'Arriscar: ' + maximo.lista.map(function (o) { return o.fonte; }).join(' + ') + ' (' + pct(maximo.poupa) + ')', onclick: function () { sugerir('incerto'); mostrar(); } }) : '',
      el('h3', { texto: 'Todas as ofertas' }), ofertas);
  }

  function copiar(e) {
    var b = e.currentTarget, c = b.textContent;
    function feito(t) { b.textContent = t; setTimeout(function () { b.textContent = c; }, 1200); }
    if (!navigator.clipboard) return feito('Copia à mão: ' + c);
    navigator.clipboard.writeText(c).then(function () { feito('Copiado'); }, function () { feito('Copia à mão: ' + c); });
  }

  var espera;
  $('q').addEventListener('input', function () { clearTimeout(espera); espera = setTimeout(mudou, 120); });
  ['fonte', 'combo', 'ordem'].forEach(function (id) { $(id).addEventListener('change', mudou); });
  $('mais').addEventListener('click', function () { limite += MAX; listar(); });
  fetch('dados.json', { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('erro ' + r.status);
    return r.json();
  }).then(receber).catch(function (e) {
    $('info').textContent = 'Não consegui abrir as ofertas (' + e.message + '). Recarrega a página.';
  });
})();
