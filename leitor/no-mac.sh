#!/bin/sh
# Lê as fontes que recusam os servidores do GitHub e envia-as para o main. Quem o chama é o launchd (ver instalar-mac.sh).
set -eu
export GIT_TERMINAL_PROMPT=0
principal() {
  cd "$(dirname "$0")/.."
  echo "== $(date '+%F %T')"
  # O reset apaga alterações por gravar: só pode correr na cópia feita pelo instalar-mac.sh
  [ "$(git config --local descontos.automatico || true)" = true ] || { echo 'Esta não é a cópia automática, não faço nada'; exit 1; }
  git fetch -q origin main
  git reset -q --hard origin/main
  node leitor/atualizar.js --mac
  git add site/dados.json
  git diff --cached --quiet && return 0
  git commit -q -m "Ofertas lidas no Mac a $(date +%F)"
  # Se entretanto entrou outra alteração, o envio é recusado e amanhã tenta-se outra vez
  git push -q origin HEAD:main
  echo 'Enviado'
}
principal
exit 0
