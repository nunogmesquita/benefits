// Põe cada loja numa só categoria. Ordem: lista à mão, beruby, categoria da fonte, palavras no nome.
const L = require('./leitura');

const BERUBY = {
  alimentacao: 'Comer e beber', bichos: 'Animais', casa: 'Casa', desporto: 'Desporto', escritorio: 'Serviços e finanças',
  financas: 'Serviços e finanças', infantil: 'Crianças', lazer: 'Cultura e lazer', moda: 'Moda', motor: 'Carro e mota',
  'multi-loja': 'Um pouco de tudo', presentes: 'Um pouco de tudo', 'saude-e-beleza': 'Saúde e beleza', tecnologia: 'Tecnologia'
};

// A primeira regra que acertar ganha, por isso as mais específicas vêm antes.
const REGRAS = [
  ['Animais', /veterin|animal|animais|\bpets?\b|canin|felin/],
  ['Crianças', /infant|creche|bercario|crianca|brinquedo|\bbebe|\bbaby|\bkids?\b|puericultura|festas? de aniversario|animacao de festas|parque infantil|babysit/],
  ['Carro e mota', /pneu|automov|automo|\bauto\b|viatura|oficina|combustiv|\bmotas?\b|motocicl|escola de conducao|inspec/],
  ['Viagens', /hotel|hoteis|hostel|pousada|alojamento|turismo|apartament|campismo|resort|viage|viagem|rent.?a.?car|aluguer de (carros|automoveis)|casa de campo|quinta d|guest|agroturismo|cruzeiro|\baerea|mobilidade|glamping|bungalow|villas?\b|\binn\b/],
  ['Formação', /formacao|escola|colegio|centro de estudos|explicac|academia de linguas|linguas|universidade|instituto|ensino|curso|apoio escolar|academy/],
  ['Desporto', /ginasio|desport|fitness|\bgym\b|futebol|\bsurf|padel|pilates|yoga|natacao|health club|bicicleta|mergulho|equitacao|crossfit|running/],
  ['Saúde e beleza', /clinic|saude|dentar|optic|oculos|farmac|estetic|beleza|cabeleir|\bspa\b|massag|fisioterap|psicolog|nutric|ortoped|audi(c|ol)ogi|auditiv|perfum|cosmet|medic|laborator|podolog|osteopat|bem.?estar|termas|terapia|lentes|barbear|holist/],
  ['Comer e beber', /restaura|garrafeira|vinho|gourmet|chocolat|pastelaria|padaria|cafe|pizza|sushi|burger|burguer|refeic|mercearia|supermercado|talho|enoturismo|cervej|churrasq|steakhouse|taberna|tapas|gelad|marisq|peixaria|alimenta|cha\b|chas\b|cozinha|francesinh/],
  ['Cultura e lazer', /cultura|teatro|museu|galeria|musica|instrumentos musicais|parque aquatico|parque|aventura|radica|passeio|barco|cinema|livr|livraria|espetac|espectac|lazer|jardim zoologico|escape|dan[cs]a|fotograf|festival|evento|arte\b|artes\b|golfe|balao|tour/],
  ['Moda', /moda|roupa|vestu|sapat|calcad|joalh|ourives|relogi|malas|lingerie|acessorios em pele|noiv|fardas|bijut|shoes|sneaker/],
  ['Tecnologia', /informatica|tecnolog|telecom|telemov|comput|tinteir|eletronic|electronic|software|vpn/],
  ['Casa', /mobil|decorac|colch|eletrodom|electrodom|\bcasa\b|jardin|flor(es|ista)|lavandaria|limpeza|energia|ar condicionado|remodel|construcao|iluminac|tapete|bricol|textil/],
  ['Serviços e finanças', /servico|segur|banco|credito|financ|contabil|advog|juridic|imobili|funer|grafica|seguranca|consult|mudanc|residencia|lar\b|apoio domiciliario/],
  ['Um pouco de tudo', /comercio|loja online|outlet|presentes|centro comercial/]
];
const ORDEM = ['Moda', 'Casa', 'Tecnologia', 'Saúde e beleza', 'Comer e beber', 'Viagens', 'Desporto', 'Cultura e lazer',
  'Crianças', 'Animais', 'Carro e mota', 'Formação', 'Serviços e finanças', 'Um pouco de tudo', 'Outras'];

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const regra = t => (REGRAS.find(([, re]) => re.test(norm(t))) || [])[0];

/** mao: { categoria: [lojas] }. Devolve { categoria: [chaves] }. */
function agrupar(ofertas, mao = {}) {
  const fixa = {}, porLoja = {}, r = Object.fromEntries(ORDEM.map(c => [c, []]));
  for (const [c, lojas] of Object.entries(mao)) {
    if (!r[c]) throw new Error('Categoria desconhecida: ' + c);
    lojas.forEach(l => { fixa[L.chaveLoja(l)] = c; });
  }
  ofertas.forEach(o => { (porLoja[o.chave] = porLoja[o.chave] || []).push(o); });
  for (const [chave, l] of Object.entries(porLoja)) {
    const bb = l.find(o => o.fonte === 'beruby' && ORDEM.includes(o.categoria));
    const c = fixa[chave] || (bb && bb.categoria) || l.map(o => o.categoria !== 'Geral' && o.fonte !== 'beruby' && regra(o.categoria)).find(Boolean)
      || (l.some(o => o.categoria === 'Viagens') && 'Viagens') || regra(l[0].loja) || 'Outras';
    r[c].push(chave);
  }
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v.length).map(([c, v]) => [c, v.sort()]));
}
module.exports = { BERUBY, ORDEM, agrupar };
