# Descontos cá de casa

Página que junta descontos e cashback de várias fontes: o desconto, as condições e a ligação para cada oferta. É estática (GitHub Pages) e as ofertas são lidas uma vez por dia por uma tarefa do GitHub Actions. Não há dependências para instalar.

## Fontes

| Fonte | Como atualiza |
|---|---|
| beruby, MB WAY UP! | Todos os dias |
| Ordem dos Enfermeiros, Vodafone Happy | Uma vez por semana (do Happy só se leem os parceiros, o desconto vê-se na app) |
| Cartão Jovem | Uma vez por semana, a partir do Mac, porque a ligação falha a partir do GitHub |
| Edenred | Uma vez por semana, a partir do Mac, porque o site recusa os servidores do GitHub. Só as vantagens de quem usa o cartão. As marcadas "regressa em breve" ficam de fora |
| Picodi | À mão, em `dados/picodi.json`: só o cashback, copiado do site com a sessão iniciada (o JSON com `shops`, tal e qual). Quando voltares a copiar, muda a data em `dados/lidas-a-mao.json` |
| Coverflex | À mão, em `dados/coverflex.json` (sem códigos, que são só para membros) |
| Cartão Continente | À mão, em `dados/continente.json`: só as marcas, o desconto vê-se no site |
| Parcerias EDP e Galp | À mão, em `dados/parcerias.json` |
| Museus grátis (Acesso 52) | À mão, em `dados/museus.json`. Quando um reabrir, apaga-lhe o `fechado` |
| novobanco e outras | À mão, em `dados/minhas.csv`. Quando voltares a copiar o novobanco, muda a data em `dados/lidas-a-mao.json` |

Se uma fonte falhar, ficam as ofertas anteriores e o rodapé da página diz desde quando. Ao fim de 15 dias sem uma leitura boa, a tarefa falha e o GitHub avisa por email.

## Leitura no Mac

O Mac verifica todos os dias às 19:30 se está na altura de ler o Edenred e o Cartão Jovem (de 7 em 7 dias, ou se a última tentativa falhou) e envia as ofertas para o `main`. Se estiver a dormir a essa hora, fá-lo quando acordar; se estiver desligado, no dia seguinte. Usa uma cópia só dele do repositório, em `~/Library/Application Support/descontos/repo`, e o registo fica em `~/Library/Logs/descontos.log`.

O código que vem do GitHub corre fechado: só lê essa cópia, só escreve `site/dados.json` e não abre outros programas. O guião que trata disso (`leitor/no-mac.sh`) é copiado para fora do repositório ao instalar; se o mudares, volta a instalar.

```
sh leitor/instalar-mac.sh           # instalar, ou voltar a instalar
sh leitor/instalar-mac.sh --tirar   # desligar
```

## Acrescentar ofertas

Edita `dados/minhas.csv` no GitHub (lápis) e grava; a página atualiza-se sozinha. O separador é o ponto e vírgula:

```
loja;fonte;tipo;desconto;onde;validade;link;notas
Loja Exemplo;novobanco;Cashback;5%;Loja;31/01/2027;;
```

Cada loja fica numa só categoria. Se uma estiver mal arrumada, põe o nome dela na categoria certa em `dados/categorias.json`; o resto vem do beruby ou das regras em `leitor/categorias.js`.

Quando a mesma loja aparece com dois nomes, junta-os em `dados/nomes-iguais.json`.

## O valor na lista

Cada loja mostra a sua melhor oferta: primeiro as que valem na loja toda, depois as percentagens antes dos euros. Os descontos não se somam. A regra está em `site/motor.js`.

## Os logótipos

Vêm dos mesmos sites que as ofertas (campo `imagem` em `site/dados.json`) e abrem-se diretamente de lá, sem cópia no repositório. Se um não abrir, a página tenta o de outra fonte; sem nenhum, mostra a inicial da loja. As listas do novobanco, da Coverflex, do Cartão Continente, da EDP e da Galp não trazem logótipos: usa-se o ícone do site da loja, que está em `dados/sites.json` (nome da loja e endereço; se o ícone não abrir, experimenta com `www.` ou com `https://` antes). Só lá estão as que têm um ícone próprio e um site confirmado; para acrescentar uma, junta uma linha. Se o ícone não servir, em vez do site pode estar o endereço de uma imagem (`https://loja.pt/logo.png`), e um logótipo branco escreve-se `{"site": "loja.pt", "fundo": "escuro"}`. As lojas das fontes lidas que vêm sem logótipo (algumas do Cartão Jovem) estão em `dados/sites-lidas.json`, no mesmo formato. Os museus têm o `site` em `dados/museus.json`, com `"fundo": "escuro"` quando o logótipo é branco; os que não têm logótipo usam uma `foto` do Wikimedia Commons, com o autor e a licença, que aparecem na página do museu. Um site novo tem de entrar também no `img-src` de `site/index.html`.

## Correr no computador

```
node leitor/atualizar.js     # lê o que estiver por atualizar
node --test 'testes/*.test.js'
python3 -m http.server 4180 --bind 127.0.0.1 --directory site
```

O último comando mostra a página em http://127.0.0.1:4180, só neste computador.

Projeto pessoal, sem ligação às marcas. Confirma sempre as condições em cada fonte.

## Mapa

O botão **Mapa** (ou `#mapa` no endereço) mostra onde ficam as lojas e os museus. Os pontos estão em `site/mapa.json`,
que não é atualizado pela tarefa diária: uma loja nova só aparece no mapa depois de correr, à mão,

```bash
node leitor/moradas.js
```

As moradas vêm de `dados/moradas.json` (vistas à mão), da Ordem dos Enfermeiros, do Cartão Jovem e do
OpenStreetMap, com as regras de `dados/mapa-regras.json`. Mapa © OpenStreetMap; desenhado com o Leaflet (`site/leaflet/`).
