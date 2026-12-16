#!/bin/sh
# Compila il motore puro (senza browser) e lancia i test in Node.
set -e
cd "$(dirname "$0")/.."
rm -rf /tmp/sc3js
npx tsc -p tsconfig.test.json --outDir /tmp/sc3js --noEmitOnError || echo '!!! ERRORI TSC — il test gira sul codice vecchio o non aggiornato'
node /tmp/sc3js/tests/engine.test.js

