#!/bin/sh
# Lê as fontes que recusam os servidores do GitHub e envia-as para o main. Quem o chama é o launchd (ver instalar-mac.sh).
# O que corre é a cópia deste ficheiro que está ao lado de repo/, fora do que se descarrega: mudá-lo no GitHub não chega
# para mudar o que o Mac faz. O código descarregado só corre fechado: lê o repositório, escreve o dados.json e vai à rede.
set -eu
export GIT_TERMINAL_PROMPT=0
cd "$(dirname "$0")/repo"
REPO="$(pwd -P)"
NODE="$(realpath "$(command -v node)")"
echo "== $(date '+%F %T')"
# O reset apaga alterações por gravar: só pode correr na cópia feita pelo instalar-mac.sh
[ "$(git config --local descontos.automatico || true)" = true ] || { echo 'Esta não é a cópia automática, não faço nada'; exit 1; }
git fetch -q origin main
git reset -q --hard origin/main

# Quem fecha é o macOS; as opções do node são uma segunda barreira. Os sockets locais ficam de fora por causa do ssh-agent.
FECHADO='(version 1)
(allow default)
(deny file-read* (subpath (param "CASA")))
(deny file-write*)
(deny process-exec*)
(deny network-outbound (remote unix-socket))
(allow network-outbound (literal "/private/var/run/mDNSResponder"))
(allow process-exec* (literal (param "NODE")))
(allow file-read-metadata)
(allow file-read* (subpath (param "REPO")))
(allow file-write* (literal (param "DADOS")) (literal "/dev/null"))'
env -i PATH=/usr/bin:/bin /usr/bin/sandbox-exec -D "CASA=$HOME" -D "REPO=$REPO" -D "DADOS=$REPO/site/dados.json" -D "NODE=$NODE" -p "$FECHADO" \
  "$NODE" --permission --allow-net --allow-fs-read="$REPO/leitor" --allow-fs-read="$REPO/dados" --allow-fs-read="$REPO/site" \
  --allow-fs-write="$REPO/site/dados.json" "$REPO/leitor/atualizar.js" --mac

git add site/dados.json
git diff --cached --quiet && exit 0
git commit -q -m "Ofertas lidas no Mac a $(date +%F)"
# Se entretanto entrou outra alteração, o envio é recusado e amanhã tenta-se outra vez
git push -q origin HEAD:main
echo 'Enviado'
