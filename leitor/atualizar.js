// node leitor/atualizar.js [--tudo] [--mac] [--so "Picodi"]   -> site/dados.json
const fs = require('fs'), path = require('path');
const FICHEIRO = path.join(__dirname, '..', 'site', 'dados.json');
const hojeLisboa = d => d.toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }).slice(0, 16);

/** Junta uma leitura nova às ofertas que já havia. Lança erro se parecer que o site mudou. */
function juntar(antigas, nome, novas, partes) {
  if (partes) {
    const lidas = new Set(novas.lidas), existentes = new Set(novas.existentes);
    return antigas.filter(o => { const s = o.id.split(':')[1]; return o.fonte !== nome || (!lidas.has(s) && existentes.has(s)); }).concat(novas);
  }
  const havia = antigas.filter(o => o.fonte === nome).length;
  if (!novas.length || (havia >= 10 && novas.length < havia / 2)) throw new Error(`só vieram ${novas.length} ofertas, antes havia ${havia}`);
  return antigas.filter(o => o.fonte !== nome).concat(novas);
}

async function atualizar(estado, fontes, { agora = new Date(), tudo = false, so = '' } = {}) {
  const nomes = Object.keys(fontes).filter(n => {
    if (so) return n === so;
    const u = estado.fontes[n]?.ok;
    return tudo || !u || agora - new Date(u) > (fontes[n].dias - 0.5) * 864e5;
  });
  // Sites diferentes ao mesmo tempo; dentro de cada site, devagar
  const lidas = await Promise.all(nomes.map(async n => {
    try { return { n, r: await fontes[n].ler(estado.fontes[n]?.parte || 0) }; } catch (e) { return { n, erro: e.message }; }
  }));
  for (const { n, r, erro } of lidas) {
    const f = estado.fontes[n] = estado.fontes[n] || {};
    try {
      if (erro) throw new Error(erro);
      estado.ofertas = juntar(estado.ofertas, n, r, fontes[n].partes);
      f.ok = agora.toISOString(); delete f.erro;
      if (fontes[n].partes && r.completa) f.parte = ((f.parte || 0) + 1) % fontes[n].partes;
    } catch (e) { f.erro = e.message; }
    f.total = estado.ofertas.filter(o => o.fonte === n).length;
    console.log(`${n}: ${f.total} ofertas${f.erro ? ' | FALHOU: ' + f.erro : ''}`);
  }
  return estado;
}

function comFixas(estado, fixas) {
  const fora = new Set(Object.keys(require('./fontes')));
  estado.ofertas = estado.ofertas.filter(o => fora.has(o.fonte) && !o.id.startsWith('eu:'))
    .concat(fixas.coverflex(), fixas.continente(), fixas.parcerias(), fixas.museus(), fixas.minhas());
  const iguais = fixas.nomesIguais();
  estado.ofertas.forEach(o => { o.chave = iguais[o.chave] || o.chave; });
  if (fixas.completarLogotipos) fixas.completarLogotipos(estado.ofertas);
  estado.categorias = require('./categorias').agrupar(estado.ofertas, fixas.categorias ? fixas.categorias() : {});
  // Ficam fora de "fontes" para o vigiar.js não se queixar delas
  estado.manuais = Object.fromEntries(Object.entries(fixas.lidasAMao ? fixas.lidasAMao() : {})
    .map(([n, dia]) => [n, { dia, total: estado.ofertas.filter(o => o.fonte === n).length }]));
  return estado;
}

/** Uma oferta por linha e sem campos vazios: o histórico do git fica pequeno. */
function escrever(e) {
  const limpa = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== false && v !== undefined));
  const linhas = e.ofertas.map(limpa).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map(o => JSON.stringify(o));
  return `{"atualizado":${JSON.stringify(e.atualizado)},\n"fontes":${JSON.stringify(e.fontes, null, 1)},\n"manuais":${JSON.stringify(e.manuais || {}, null, 1)},\n"categorias":${JSON.stringify(e.categorias || {}, null, 1)},\n"ofertas":[\n${linhas.join(',\n')}\n]}\n`;
}

/** No GitHub saltam-se as fontes "mac". Com --mac leem-se só essas, e só se estiver na altura ou se a última tentativa falhou. */
function escolher(fontes, estado, { github = false, mac = false, agora = new Date() } = {}) {
  return Object.fromEntries(Object.entries(fontes).filter(([n, f]) => {
    if (!mac) return !(github && f.mac);
    const e = estado.fontes[n];
    return f.mac && (!e?.ok || !!e.erro || agora - new Date(e.ok) > (f.dias - 0.5) * 864e5);
  }));
}

async function correr(args) {
  const estado = fs.existsSync(FICHEIRO) ? JSON.parse(fs.readFileSync(FICHEIRO, 'utf8')) : { fontes: {}, ofertas: [] };
  const i = args.indexOf('--so'), mac = args.includes('--mac');
  const fontes = escolher(require('./fontes'), estado, { github: !!process.env.GITHUB_ACTIONS, mac });
  if (mac && !Object.keys(fontes).length) return console.log('Nada para ler hoje');
  await atualizar(estado, fontes, { tudo: mac || args.includes('--tudo'), so: i < 0 ? '' : args[i + 1] });
  comFixas(estado, require('./fixas'));
  estado.atualizado = hojeLisboa(new Date());
  fs.writeFileSync(FICHEIRO, escrever(estado));
  console.log(`${estado.ofertas.length} ofertas no total`);
}
if (require.main === module) correr(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
module.exports = { juntar, atualizar, escolher, comFixas, escrever };
