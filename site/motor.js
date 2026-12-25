/* Regras de combos. Cada oferta pertence a uma camada; só se usa uma de cada. */
var Motor = (function () {
  var CAMADAS = ['desconto', 'portal', 'cartao', 'app', 'parceria', 'fidelizacao'];
  var ORDEM = { sim: 0, provavel: 1, incerto: 2, nao: 3 };

  function expirada(o, hoje) { return !!o.validade && o.validade < hoje; }
  function ehCashback(o) { return ['portal', 'cartao', 'app', 'parceria'].indexOf(o.camada) >= 0; }
  /** Quanto vale uma oferta sobre o que se paga, sem passar do máximo dela. */
  function quanto(o, pago) { return Math.min(o.unidade === '%' ? pago * o.valor / 100 : o.valor, pago, o.maximo || Infinity); }

  /** Diz se duas ofertas podem ser usadas na mesma compra. */
  function par(a, b, testes) {
    var t = (testes || []).filter(function (x) {
      return x.chave === a.chave && ((x.a === a.fonte && x.b === b.fonte) || (x.a === b.fonte && x.b === a.fonte));
    }).pop();
    if (a.camada === b.camada) return { r: 'nao', porque: 'Só dá para usar uma oferta deste tipo' };
    if (a.onde && b.onde && a.onde !== b.onde) return { r: 'nao', porque: 'Uma é online e a outra é em loja' };
    if (t) return t.ok ? { r: 'sim', porque: 'Já testaste e funcionou' } : { r: 'nao', porque: 'Já testaste e não funcionou' };
    var c = [a.camada, b.camada];
    function tem(x) { return c.indexOf(x) >= 0; }
    if (tem('promo') && tem('desconto')) return { r: 'incerto', porque: 'Muitas lojas não aceitam códigos em artigos já em promoção' };
    if (tem('portal') && tem('desconto')) {
      if (a.fonte === b.fonte) return { r: 'sim', porque: 'O ' + a.fonte + ' permite juntar os seus códigos ao cashback' };
      return { r: 'incerto', porque: 'Os sites de cashback costumam recusar códigos de fora' };
    }
    return { r: 'provavel', porque: 'São vantagens independentes, mas sem confirmação' };
  }

  function avaliar(lista, testes) {
    var pior = 'sim', avisos = [];
    for (var i = 0; i < lista.length; i++) for (var j = i + 1; j < lista.length; j++) {
      var p = par(lista[i], lista[j], testes);
      if (ORDEM[p.r] > ORDEM[pior]) pior = p.r;
      if (p.r !== 'sim') avisos.push({ a: lista[i], b: lista[j], r: p.r, porque: p.porque });
    }
    return { r: pior, avisos: avisos };
  }

  /** Os descontos baixam o preço; cada cashback é uma percentagem do que se paga. */
  function calcular(lista, preco) {
    var pago = preco, passos = [];
    lista.filter(function (o) { return !ehCashback(o); }).forEach(function (o) {
      if (!(o.valor > 0) || (o.unidade !== '%' && o.unidade !== '€')) return;
      var d = quanto(o, pago);
      pago -= d; passos.push({ o: o, valor: d });
    });
    var volta = 0;
    lista.filter(ehCashback).forEach(function (o) {
      if (!(o.valor > 0) || (o.unidade !== '%' && o.unidade !== '€')) return;
      var d = quanto(o, pago);
      volta += d; passos.push({ o: o, valor: d });
    });
    volta = Math.min(volta, pago);
    return { pago: pago, volta: volta, final: pago - volta, passos: passos };
  }

  /** Melhor combo automático: só ofertas em %, para a loja toda e dentro do prazo. */
  function melhor(ofertas, op) {
    var limite = ORDEM[op.aceitar || 'provavel'];
    var uteis = ofertas.filter(function (o) {
      return o.unidade === '%' && o.valor > 0 && o.ambito !== 'selecionado' && !expirada(o, op.hoje) &&
        (!op.canal || !o.onde || o.onde === op.canal);
    });
    var combos = [[]];
    CAMADAS.forEach(function (c) {
      var desta = uteis.filter(function (o) { return o.camada === c; })
        .sort(function (a, b) { return b.valor - a.valor; }).slice(0, 6);
      var novos = [];
      combos.forEach(function (k) {
        novos.push(k);
        desta.forEach(function (o) {
          if (k.every(function (x) { return ORDEM[par(x, o, op.testes).r] <= limite; })) novos.push(k.concat(o));
        });
      });
      combos = novos;
    });
    var m = null;
    combos.forEach(function (k) {
      if (!k.length) return;
      var f = calcular(k, 100).final;
      if (!m || f < m.final - 1e-9 || (Math.abs(f - m.final) < 1e-9 && k.length < m.lista.length)) m = { lista: k, final: f };
    });
    return m && { lista: m.lista, poupa: 100 - m.final, estado: avaliar(m.lista, op.testes) };
  }

  return { CAMADAS: CAMADAS, par: par, avaliar: avaliar, calcular: calcular, melhor: melhor, expirada: expirada, ehCashback: ehCashback };
})();

if (typeof module !== 'undefined') module.exports = Motor;
