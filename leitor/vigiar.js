// Falha (e o GitHub avisa por email) se uma fonte estiver há mais de 15 dias sem uma leitura boa.
const { fontes } = require('../site/dados.json');
const velhas = Object.entries(fontes).filter(([, f]) => !f.ok || Date.now() - new Date(f.ok) > 15 * 864e5);
velhas.forEach(([n, f]) => console.error(`${n}: sem leitura desde ${f.ok || 'sempre'}. ${f.erro || ''}`));
process.exit(velhas.length ? 1 : 0);
