/* Escolhe a oferta que representa cada loja na lista. */
var Motor = (function () {
  function expirada(o, hoje) { return !!o.validade && o.validade < hoje; }

  /** Primeiro as que valem na loja toda, depois as % antes dos €, e só então o valor. Em empate ganha a que não é "até". */
  function comparar(a, b) {
    return (a.ambito === 'selecionado') - (b.ambito === 'selecionado') || (b.unidade === '%') - (a.unidade === '%') ||
      b.valor - a.valor || !!a.ate - !!b.ate;
  }

  /** A melhor oferta com valor e dentro do prazo, ou null. */
  function melhor(ofertas, hoje) {
    return ofertas.filter(function (o) { return o.valor > 0 && !expirada(o, hoje); }).sort(comparar)[0] || null;
  }

  return { melhor: melhor, comparar: comparar, expirada: expirada };
})();

if (typeof module !== 'undefined') module.exports = Motor;
