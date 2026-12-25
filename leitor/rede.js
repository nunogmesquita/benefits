// Pedidos aos sites: poucos de cada vez, com pausa, e identificados como robô.
const AGENTE = 'Mozilla/5.0 (compatible; leitor-de-descontos/1.0; uso pessoal, 1x por dia)';
const esperar = ms => new Promise(r => setTimeout(r, ms));

async function buscar(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': AGENTE, 'accept-language': 'pt-PT,pt;q=0.9' }, signal: AbortSignal.timeout(30000) });
    if (r.ok) return await r.text();
    console.warn(`  ${r.status} ${url}`);
  } catch (e) { console.warn(`  ${e.name} ${url}`); }
  return null;
}
async function buscarTodos(urls, tamanho = 6, pausa = 700) {
  const r = [];
  for (let i = 0; i < urls.length; i += tamanho) {
    if (i) await esperar(pausa);
    r.push(...await Promise.all(urls.slice(i, i + tamanho).map(buscar)));
  }
  return r;
}
module.exports = { buscar, buscarTodos, esperar };
