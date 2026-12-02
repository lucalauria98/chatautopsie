#!/bin/bash
# Doppelklick startet Chatautopsie.
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js fehlt. Installieren mit:  brew install node"
  read -r -p "Enter zum Schließen..."
  exit 1
fi

if ! curl -s --max-time 2 http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  if command -v ollama >/dev/null 2>&1; then
    echo "Starte Ollama im Hintergrund..."
    ollama serve >/dev/null 2>&1 &
    sleep 2
  fi
fi

exec node bin/chatautopsie.js
