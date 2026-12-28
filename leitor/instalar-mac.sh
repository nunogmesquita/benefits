#!/bin/sh
# Instala (ou, com --tirar, desliga) a leitura no Mac: uma cópia do repositório, o no-mac.sh ao lado dela e uma tarefa diária do launchd.
set -eu
NOME=io.github.nunogmesquita.descontos
PASTA="$HOME/Library/Application Support/descontos/repo"
GUIAO="$(dirname "$PASTA")/no-mac.sh"
PLIST="$HOME/Library/LaunchAgents/$NOME.plist"
REGISTO="$HOME/Library/Logs/descontos.log"
AQUI="$(cd "$(dirname "$0")/.." && pwd)"

launchctl bootout "gui/$(id -u)/$NOME" 2>/dev/null || true
if [ "${1:-}" = --tirar ]; then
  rm -f "$PLIST"
  echo "Desligado. A cópia ficou em $PASTA"
  exit 0
fi

if [ ! -d "$PASTA/.git" ]; then
  mkdir -p "$(dirname "$PASTA")"
  git clone -q --branch main "$(git -C "$AQUI" remote get-url origin)" "$PASTA"
fi
git -C "$PASTA" config descontos.automatico true
git -C "$PASTA" config user.name "$(git -C "$AQUI" config user.name)"
git -C "$PASTA" config user.email "$(git -C "$AQUI" config user.email)"

cp "$AQUI/leitor/no-mac.sh" "$GUIAO"
mkdir -p "$(dirname "$PLIST")" "$(dirname "$REGISTO")"
cat > "$PLIST" <<FIM
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$NOME</string>
  <key>ProgramArguments</key><array><string>/bin/sh</string><string>$GUIAO</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$(command -v node)"):/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>19</integer><key>Minute</key><integer>30</integer></dict>
  <key>StandardOutPath</key><string>$REGISTO</string>
  <key>StandardErrorPath</key><string>$REGISTO</string>
</dict></plist>
FIM
plutil -lint -s "$PLIST"
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Instalado: todos os dias às 19:30. Registo em $REGISTO"
